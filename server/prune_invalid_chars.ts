import db from './src/database';
import dotenv from 'dotenv';

dotenv.config();

console.log('Starting character pruning...');

const chars = db.prepare('SELECT char, strokes_data FROM characters').all() as { char: string, strokes_data: string | null }[];

console.log(`Checking ${chars.length} characters...`);

const CONCURRENCY_LIMIT = 10;
let processed = 0;
let deleted = 0;

async function checkAndPrune(char: string, hasCachedStrokes: boolean) {
    if (hasCachedStrokes) {
        // Already verified and cached
        return;
    }

    try {
        const encodedChar = encodeURIComponent(char);
        const response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodedChar}.json`);

        if (!response.ok) {
            if (response.status === 404) {
                console.log(`Deleting ${char} (No stroke data found)`);
                // Delete from user_progress FIRST to avoid FK constraint
                db.prepare('DELETE FROM user_progress WHERE char_id = ?').run(char);
                db.prepare('DELETE FROM characters WHERE char = ?').run(char);
                deleted++;
            } else {
                console.error(`Error checking ${char}: ${response.status}`);
            }
        } else {
            // Optional: Cache it now to save future lookups
            const data = await response.json();
            db.prepare('UPDATE characters SET strokes_data = ? WHERE char = ?').run(JSON.stringify(data), char);
        }
    } catch (error) {
        console.error(`Network error checking ${char}:`, error);
    }
}

async function run() {
    const executing: Promise<void>[] = [];

    for (const item of chars) {
        const p = checkAndPrune(item.char, !!item.strokes_data).then(() => {
            processed++;
            if (processed % 10 === 0) {
                process.stdout.write(`\rProcessed ${processed}/${chars.length} (Deleted: ${deleted})`);
            }
            executing.splice(executing.indexOf(p), 1);
        });

        executing.push(p);

        if (executing.length >= CONCURRENCY_LIMIT) {
            await Promise.race(executing);
        }
    }

    await Promise.all(executing);
    console.log(`\nFinished. Deleted ${deleted} characters.`);
}

run();
