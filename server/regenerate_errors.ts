import db from './src/database';
import { processBatch } from './src/gemini';
import dotenv from 'dotenv';

dotenv.config();

console.log('Starting error regeneration...');

// Find characters with potential issues:
// 1. Empty compounds (empty array or null)
// 2. Malformed JSON (though previous script fixed this, good to double check)
// 3. Missing pinyin or meanings
const chars = db.prepare('SELECT char, compounds, pinyin, meanings FROM characters').all() as any[];

const badChars: string[] = [];

for (const char of chars) {
    let isBad = false;

    // Check compounds
    try {
        const compounds = JSON.parse(char.compounds);
        if (!Array.isArray(compounds) || compounds.length === 0) {
            console.log(`Found empty/invalid compounds for: ${char.char}`);
            isBad = true;
        } else if (typeof compounds[0] === 'string') {
            console.log(`Found string compounds (malformed) for: ${char.char}`);
            isBad = true;
        }
    } catch (e) {
        console.log(`Found unparseable compounds for: ${char.char}`);
        isBad = true;
    }

    // Check pinyin/meanings
    if (!isBad) {
        try {
            const p = JSON.parse(char.pinyin);
            const m = JSON.parse(char.meanings);
            if (!p || !m || m.length === 0) {
                console.log(`Found missing pinyin/meanings for: ${char.char}`);
                isBad = true;
            }
        } catch (e) {
            console.log(`Found unparseable pinyin/meanings for: ${char.char}`);
            isBad = true;
        }
    }

    if (isBad) {
        badChars.push(char.char);
    }
}

console.log(`Found ${badChars.length} erroneous characters.`);

if (badChars.length > 0) {
    const BATCH_SIZE = 10;
    const run = async () => {
        for (let i = 0; i < badChars.length; i += BATCH_SIZE) {
            const batch = badChars.slice(i, i + BATCH_SIZE);
            console.log(`Regenerating batch: ${batch.join('')}`);
            try {
                await processBatch(batch);
                console.log('Batch done.');
            } catch (e) {
                console.error('Batch failed:', e);
            }
            // Small delay to be nice to API
            await new Promise(r => setTimeout(r, 1000));
        }
        console.log('Regeneration complete.');
    };
    run();
} else {
    console.log('No errors found.');
}
