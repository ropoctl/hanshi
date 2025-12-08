import db from './src/database';

console.log('Starting DB fix...');

const chars = db.prepare('SELECT char, compounds FROM characters').all() as { char: string, compounds: string }[];

let fixedCount = 0;

const updateStmt = db.prepare('UPDATE characters SET compounds = ? WHERE char = ?');

for (const char of chars) {
    try {
        const compounds = JSON.parse(char.compounds);
        if (Array.isArray(compounds) && compounds.length > 0 && typeof compounds[0] === 'string') {
            // It's an array of strings, need to parse each string
            console.log(`Fixing ${char.char}...`);
            const fixedCompounds = compounds.map((c: string) => {
                try {
                    return JSON.parse(c);
                } catch (e) {
                    console.error(`Failed to parse compound for ${char.char}:`, c);
                    return null;
                }
            }).filter(c => c !== null);

            if (fixedCompounds.length === 0) {
                console.log(`Deleting empty character: ${char.char}`);
                db.prepare('DELETE FROM characters WHERE char = ?').run(char.char);
            } else {
                updateStmt.run(JSON.stringify(fixedCompounds), char.char);
                fixedCount++;
            }
        }
    } catch (error) {
        console.error(`Error processing ${char.char}:`, error);
        // Delete corrupted data
        console.log(`Deleting corrupted character: ${char.char}`);
        db.prepare('DELETE FROM characters WHERE char = ?').run(char.char);
    }
}

console.log(`Finished. Fixed ${fixedCount} characters.`);
