import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.resolve(__dirname, '../../../hanshi.db');
console.log(`Opening database at ${dbPath}...`);
const db = new Database(dbPath);

function migrate() {
    // Check for missing columns in user_progress (FSRS)
    try {
        const progCols = db.prepare("PRAGMA table_info(user_progress)").all() as any[];
        if (!progCols.find(c => c.name === 'stability')) {
            console.log('Adding stability column...');
            db.prepare("ALTER TABLE user_progress ADD COLUMN stability REAL").run();
        }
        if (!progCols.find(c => c.name === 'difficulty')) {
            console.log('Adding difficulty column...');
            db.prepare("ALTER TABLE user_progress ADD COLUMN difficulty REAL").run();
        }
    } catch (e) {
        console.error('Error checking/adding columns:', e);
        return;
    }

    // Data Migration: Populate NULL stability/difficulty
    const needsMigration = db.prepare("SELECT count(*) as count FROM user_progress WHERE stability IS NULL").get() as any;

    if (needsMigration.count > 0) {
        console.log(`Found ${needsMigration.count} rows needing migration to FSRS...`);
        const rows = db.prepare("SELECT user_id, char_id, type, srs_stage FROM user_progress WHERE stability IS NULL").all() as any[];

        const update = db.prepare("UPDATE user_progress SET stability = ?, difficulty = ? WHERE user_id = ? AND char_id = ? AND type = ?");

        let updated = 0;
        const transaction = db.transaction((items) => {
            for (const row of items) {
                // Approximate stability based on SRS stage (Exponential backoff)
                let s = 0;
                const stage = Number(row.srs_stage);
                if (stage > 0) {
                    if (stage === 1) s = 1;
                    else if (stage === 2) s = 3;
                    else if (stage === 3) s = 7;
                    else s = 7 * Math.pow(2, stage - 3);
                }

                // Default difficulty to 5.0
                const d = 5.0;

                update.run(s, d, row.user_id, row.char_id, row.type);
                updated++;
            }
        });

        transaction(rows);
        console.log(`Successfully migrated ${updated} rows.`);
    } else {
        console.log("No rows need migration.");
    }
}

migrate();
console.log("Done.");
