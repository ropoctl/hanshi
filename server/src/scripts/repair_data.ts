import db from '../database';
import { processBatch } from '../gemini';
import { CharacterMetadata } from '../types';

async function repairData() {
    console.log('Starting data repair...');

    // 1. Find characters with missing strokes
    const missingStrokes = db.prepare('SELECT char FROM characters WHERE strokes_data IS NULL').all() as { char: string }[];
    console.log(`Found ${missingStrokes.length} characters with missing strokes.`);

    if (missingStrokes.length > 0) {
        console.log('Fetching strokes...');
        for (const { char } of missingStrokes) {
            try {
                const encodedChar = encodeURIComponent(char);
                let response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodedChar}.json`);
                if (!response.ok) {
                    response = await fetch(`https://cdn.jsdelivr.net/npm/hanzi-writer-data-traditional@2.0/${encodedChar}.json`);
                }

                if (response.ok) {
                    const data = await response.json();
                    db.prepare('UPDATE characters SET strokes_data = ? WHERE char = ?').run(JSON.stringify(data), char);
                    console.log(`Updated strokes for ${char}`);
                } else {
                    console.log(`No stroke data found for ${char}`);
                }
            } catch (e) {
                console.error(`Error fetching strokes for ${char}:`, e);
            }
        }
    }

    // 2. Find characters with missing metadata (meanings is null or empty array string)
    // We check for '[]' or null just in case.
    const missingMetadata = db.prepare(`
        SELECT char FROM characters 
        WHERE meanings IS NULL 
        OR meanings = '[]'
        OR pinyin IS NULL
        OR compounds IS NULL
    `).all() as { char: string }[];

    console.log(`Found ${missingMetadata.length} characters with missing metadata.`);

    if (missingMetadata.length > 0) {
        const charsToProcess = missingMetadata.map(c => c.char);
        const BATCH_SIZE = 10;

        for (let i = 0; i < charsToProcess.length; i += BATCH_SIZE) {
            const batch = charsToProcess.slice(i, i + BATCH_SIZE);
            console.log(`Processing batch ${i / BATCH_SIZE + 1}: ${batch.join('')}`);
            try {
                await processBatch(batch);
                // Wait a bit to avoid rate limits
                await new Promise(resolve => setTimeout(resolve, 2000));
            } catch (e) {
                console.error(`Failed to process batch: ${batch.join('')}`, e);
            }
        }
    }

    console.log('Repair complete.');
}

repairData();
