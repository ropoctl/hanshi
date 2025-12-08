import { GoogleGenerativeAI } from '@google/generative-ai';
import db from './src/database';
import { processBatch } from './src/gemini';
import dotenv from 'dotenv';

dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

async function identifyTraditional(chars: string[]) {
    const prompt = `
    Analyze the following Chinese characters. Identify which ones are Traditional Chinese characters that have a DIFFERENT Simplified Chinese form.
    Return a JSON array of objects, where each object has:
    - "traditional": the traditional character from the list
    - "simplified": the corresponding simplified character

    Only include characters that are Traditional and different from Simplified.
    If a character is already Simplified or stays the same, do NOT include it.

    Characters: ${chars.join('')}
    `;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const match = text.match(/\[[\s\S]*\]/);
        if (!match) throw new Error('No JSON array found in response');
        const jsonStr = match[0];
        return JSON.parse(jsonStr) as { traditional: string, simplified: string }[];
    } catch (e) {
        console.error('Error identifying traditional chars:', e);
        return [];
    }
}

async function run() {
    console.log('Starting Traditional -> Simplified conversion...');

    // 1. Get all characters
    const allChars = db.prepare('SELECT char FROM characters').all() as { char: string }[];
    const charList = allChars.map(c => c.char);

    console.log(`Scanning ${charList.length} characters...`);

    // 2. Identify Traditional ones (in batches to avoid huge prompts)
    const BATCH_SIZE = 50;
    const toConvert: { traditional: string, simplified: string }[] = [];

    for (let i = 0; i < charList.length; i += BATCH_SIZE) {
        const batch = charList.slice(i, i + BATCH_SIZE);
        const results = await identifyTraditional(batch);
        toConvert.push(...results);
        console.log(`Scanned batch ${i}-${i + batch.length}, found ${results.length} traditional chars.`);
        // Rate limit niceness
        await new Promise(r => setTimeout(r, 1000));
    }

    console.log(`Found total ${toConvert.length} characters to convert.`);

    // 3. Process conversions
    for (const item of toConvert) {
        const { traditional, simplified } = item;
        console.log(`Converting ${traditional} -> ${simplified}`);

        // a. Ensure Simplified exists in DB
        const existingSimp = db.prepare('SELECT char FROM characters WHERE char = ?').get(simplified);
        if (!existingSimp) {
            console.log(`Fetching metadata for ${simplified}...`);
            try {
                await processBatch([simplified]);
            } catch (e) {
                console.error(`Failed to fetch metadata for ${simplified}, skipping migration for ${traditional}`);
                continue;
            }
        }

        // b. Migrate User Progress
        // Get all users who have the traditional char
        const progressEntries = db.prepare('SELECT * FROM user_progress WHERE char_id = ?').all(traditional) as any[];

        for (const entry of progressEntries) {
            // Check if user already has the simplified version
            const existingProgress = db.prepare('SELECT * FROM user_progress WHERE user_id = ? AND char_id = ?').get(entry.user_id, simplified);

            if (existingProgress) {
                // User has both? Just delete the traditional one.
                // Maybe keep the one with higher SRS stage? 
                // For simplicity, we assume the simplified one (if existed) or the migrated one is what we want.
                // If we just added the simplified char, user won't have progress on it yet.
                // If user already had simplified char from elsewhere, we might want to merge?
                // Let's just keep the existing simplified progress if present, or move traditional progress if not.
                console.log(`User ${entry.user_id} already has ${simplified}, deleting ${traditional} progress.`);
                db.prepare('DELETE FROM user_progress WHERE user_id = ? AND char_id = ?').run(entry.user_id, traditional);
            } else {
                // Move progress to simplified
                console.log(`Migrating progress for User ${entry.user_id}: ${traditional} -> ${simplified}`);
                db.prepare(`
                    UPDATE user_progress 
                    SET char_id = ? 
                    WHERE user_id = ? AND char_id = ?
                `).run(simplified, entry.user_id, traditional);
            }
        }

        // c. Delete Traditional Character from DB
        console.log(`Deleting ${traditional} from database.`);
        db.prepare('DELETE FROM characters WHERE char = ?').run(traditional);
    }

    console.log('Conversion complete.');
}

run();
