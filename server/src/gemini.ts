import { GoogleGenAI } from '@google/genai';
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
    }).nullable()).transform(arr => arr.filter((item): item is NonNullable<typeof item> => item !== null))
});

const ResponseSchema = z.array(CharacterSchema);

// Manual JSON schema for Gemini to ensure correct object generation
const jsonSchema = {
    type: 'ARRAY',
    items: {
        type: 'OBJECT',
        properties: {
            char: { type: 'STRING' },
            pinyin: { type: 'STRING' },
            meanings: { type: 'ARRAY', items: { type: 'STRING' } },
            compounds: {
                type: 'ARRAY',
                items: {
                    type: 'OBJECT',
                    properties: {
                        hanzi: { type: 'STRING' },
                        pinyin: { type: 'STRING' },
                        meaning: { type: 'STRING' }
                    },
                    required: ['hanzi', 'pinyin', 'meaning']
                }
            }
        },
        required: ['char', 'pinyin', 'meanings', 'compounds']
    }
};

const SYSTEM_PROMPT = `
You are a Chinese language expert.
For the provided Chinese characters, return a JSON array where EACH character in the input has a corresponding object in the output.

Each object must have the following keys:
- 'char': The character itself.
- 'pinyin': The pinyin with tone marks (e.g., "nǐ hǎo").
- 'meanings': A list of English definitions (array of strings).
- 'compounds': A list of 2-3 common compound words containing this character. Each compound should have:
    - 'hanzi': The compound word.
    - 'pinyin': The pinyin for the compound.
    - 'meaning': The English meaning of the compound.

Example Output Structure:
[
  {
    "char": "好",
    "pinyin": "hǎo",
    "meanings": ["good", "well"],
    "compounds": [
      { "hanzi": "你好", "pinyin": "nǐ hǎo", "meaning": "hello" },
      { "hanzi": "好处", "pinyin": "hǎo chù", "meaning": "benefit" }
    ]
  }
]

CRITICAL: You must output exactly one object for every character in the input string. Do not combine characters. Ensure 'compounds' is an array of OBJECTS, not strings.
`;

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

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
    console.log(`Starting job ${id} for ${chars.length} characters`);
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
    // Filter out existing characters (chunked to avoid SQLite limit)
    const existingChars: { char: string }[] = [];
    const CHUNK_SIZE = 900;

    for (let i = 0; i < chars.length; i += CHUNK_SIZE) {
        const chunk = chars.slice(i, i + CHUNK_SIZE);
        const result = db.prepare(`
            SELECT char FROM characters WHERE char IN (${chunk.map(() => '?').join(',')}) AND meanings IS NOT NULL
        `).all(chunk) as { char: string }[];
        existingChars.push(...result);
    }

    const existingCharSet = new Set(existingChars.map(c => c.char));
    const newChars = chars.filter(c => !existingCharSet.has(c));

    // Mark existing as processed immediately
    job.processed += (chars.length - newChars.length);

    // Validate strokes for new characters
    const validChars: string[] = [];
    const CONCURRENCY_LIMIT = 10;

    // Helper to check strokes
    const checkStroke = async (char: string) => {
        try {
            const encodedChar = encodeURIComponent(char);
            let response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodedChar}.json`);
            if (!response.ok) {
                response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data-traditional@2.0/${encodedChar}.json`);
            }

            if (response.ok) {
                const data = await response.json();
                // Cache immediately
                const update = db.prepare('UPDATE characters SET strokes_data = ? WHERE char = ?');
                const result = update.run(JSON.stringify(data), char);

                // If update didn't affect any rows (because char doesn't exist yet), insert it
                // We are in the "newChars" list, so it likely doesn't exist.
                // But we want to insert it so we can update it later with metadata.
                // Or we can just insert it now with strokes and null metadata.
                if (result.changes === 0) {
                    db.prepare('INSERT OR IGNORE INTO characters (char, strokes_data) VALUES (?, ?)').run(char, JSON.stringify(data));
                }

                validChars.push(char);
            } else {
                console.log(`Skipping ${char}: No stroke data found.`);
                // We count skipped chars as processed so progress bar moves
                job.processed++;
            }
        } catch (e) {
            console.error(`Error checking strokes for ${char}:`, e);
            job.processed++; // Treat as failed/processed
        }
    };

    // Run validation in parallel batches
    console.log(`[Strokes] Validating ${newChars.length} characters...`);
    for (let i = 0; i < newChars.length; i += CONCURRENCY_LIMIT) {
        const chunk = newChars.slice(i, i + CONCURRENCY_LIMIT);
        if (i % 50 === 0) console.log(`[Strokes] Validated ${i} / ${newChars.length}`);
        await Promise.all(chunk.map(c => checkStroke(c)));
    }
    console.log(`[Strokes] Validation complete. ${validChars.length} valid characters.`);

    const BATCH_SIZE = 10;
    const batches: string[][] = [];
    for (let i = 0; i < validChars.length; i += BATCH_SIZE) {
        batches.push(validChars.slice(i, i + BATCH_SIZE));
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
    const prompt = `Characters to process: ${chars.join('')}`;
    console.log(`[Batch] Processing ${chars.length} chars: ${chars.join('')}`);

    try {
        const response = await genAI.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: [{ role: 'user', parts: [{ text: SYSTEM_PROMPT + '\n\n' + prompt }] }],
            config: {
                responseMimeType: "application/json",
                responseSchema: jsonSchema as any
            }
        });

        const text = response.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) throw new Error('No text returned from Gemini');

        console.log(`[Batch] Raw Response: ${text.substring(0, 500)}...`);

        let data;
        try {
            data = ResponseSchema.parse(JSON.parse(text));
        } catch (parseError) {
            console.error(`[Batch] Validation Error:`, JSON.stringify(parseError, null, 2));
            console.error(`[Batch] Full Raw Response:`, text);
            throw parseError;
        }

        // Validation: Length
        if (data.length !== chars.length) {
            console.warn(`[Batch] Warning: Response length mismatch: expected ${chars.length}, got ${data.length}`);
            // We might want to proceed anyway if it's a partial success?
            // For now, let's throw to be safe, or maybe just log it.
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
        console.log(`[Batch] Success for ${chars.length} chars`);
    } catch (error) {
        console.error(`[Batch] Error processing batch: ${chars.join('')}`, error);
        throw error;
    }
}
