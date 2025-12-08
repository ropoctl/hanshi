import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import dotenv from 'dotenv';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { CharacterMetadata, ProcessingJob } from './types';
import db from './database';

dotenv.config();

console.log('Gemini Config:', {
    apiKey: process.env.GEMINI_API_KEY ? 'Set' : 'Not Set',
    baseUrl: process.env.GEMINI_BASE_URL,
    model: 'gemini-2.5-flash'
});

const CharacterSchema = z.object({
    char: z.string(),
    pinyin: z.string(),
    meanings: z.array(z.string()),
    compounds: z.array(z.object({
        hanzi: z.string(),
        pinyin: z.string(),
        meaning: z.string()
    }))
});

const ResponseSchema = z.array(CharacterSchema);

const jsonSchema = zodToJsonSchema(ResponseSchema as any, { target: 'openApi3' });

// Gemini expects a specific Schema format, but standard JSON schema is compatible if we cast or ensure structure.
// The zod-to-json-schema output needs to be cleaned up a bit (remove $schema, etc if present).
// However, the SDK types are strict. Let's try to pass it as any or cast it, 
// but it's better to ensure it matches.
// Actually, let's just use the schema object directly as it matches the structure mostly.
// We need to extract the 'schema' part if it's wrapped.

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    generationConfig: {
        responseMimeType: "application/json",
        responseSchema: jsonSchema as any // Casting to any to avoid strict type mismatch, but structure should be valid
    }
}, {
    baseUrl: process.env.GEMINI_BASE_URL
});

const jobs: Record<string, ProcessingJob> = {};

export function createJob(chars: string[]): string {
    const id = Math.random().toString(36).substring(7);
    jobs[id] = {
        id,
        total: chars.length,
        processed: 0,
        status: 'pending'
    };

    // Start processing in background
    processJob(id, chars);

    return id;
}

export function getJob(id: string): ProcessingJob | undefined {
    return jobs[id];
}

async function processJob(id: string, chars: string[]) {
    const job = jobs[id];
    if (!job) return;

    job.status = 'processing';

    // Filter out existing characters
    const existingChars = db.prepare(`
        SELECT char FROM characters WHERE char IN (${chars.map(() => '?').join(',')})
    `).all(chars) as { char: string }[];

    const existingCharSet = new Set(existingChars.map(c => c.char));
    const newChars = chars.filter(c => !existingCharSet.has(c));

    // Mark existing as processed immediately
    job.processed += (chars.length - newChars.length);

    const BATCH_SIZE = 10;
    const CONCURRENCY_LIMIT = 5;

    const batches: string[][] = [];
    for (let i = 0; i < newChars.length; i += BATCH_SIZE) {
        batches.push(newChars.slice(i, i + BATCH_SIZE));
    }

    try {
        // Simple concurrency control
        const results = [];
        const executing: Promise<void>[] = [];

        for (const batch of batches) {
            const p = (async () => {
                let retries = 3;
                while (retries > 0) {
                    try {
                        await processBatch(batch);
                        job.processed += batch.length;
                        break;
                    } catch (err) {
                        console.error(`Batch failed, retries left: ${retries - 1}`, err);
                        retries--;
                        if (retries === 0) throw err;
                        await new Promise(resolve => setTimeout(resolve, 1000 * (4 - retries)));
                    }
                }
            })();

            results.push(p);
            const e: Promise<void> = p.then(() => {
                executing.splice(executing.indexOf(e), 1);
            });
            executing.push(e);

            if (executing.length >= CONCURRENCY_LIMIT) {
                await Promise.race(executing);
            }
        }

        await Promise.all(results);
        job.status = 'completed';
    } catch (error: any) {
        console.error('Job failed:', error);
        job.status = 'failed';
        job.error = error.message;
    }
}

export async function processBatch(chars: string[]) {
    const prompt = `
    For the following Chinese characters, provide a JSON object with keys: 
    'char' (the character itself),
    'pinyin' (toned pinyin), 
    'meanings' (list of English definitions), 
    'compounds' (list of 2-3 objects with 'hanzi', 'pinyin', 'meaning').
    
    Characters: ${chars.join('')}
  `;

    try {
        const result = await model.generateContent(prompt);
        const response = result.response;
        const text = response.text();
        let data: CharacterMetadata[] = JSON.parse(text);
        if (!Array.isArray(data)) {
            data = [data] as any;
        }

        // Save to DB
        const insert = db.prepare(`
      INSERT OR REPLACE INTO characters (char, pinyin, meanings, compounds)
      VALUES (@char, @pinyin, @meanings, @compounds)
    `);

        const insertMany = db.transaction((items: CharacterMetadata[]) => {
            for (const item of items) {
                insert.run({
                    char: item.char,
                    pinyin: JSON.stringify(item.pinyin),
                    meanings: JSON.stringify(item.meanings),
                    compounds: JSON.stringify(item.compounds)
                });
            }
        });

        insertMany(data);
    } catch (error) {
        console.error('Error processing batch:', error);
        throw error;
    }
}
