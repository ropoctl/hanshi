import db from './src/database';

console.log('Starting cleanup of NULL types...');

// 1. Delete rows with NULL type
const result = db.prepare('DELETE FROM user_progress WHERE type IS NULL').run();
console.log(`Deleted ${result.changes} rows with NULL type.`);

// 2. Verify no duplicates remain
const duplicates = db.prepare(`
    SELECT user_id, char_id, type, COUNT(*) as count
    FROM user_progress
    GROUP BY user_id, char_id, type
    HAVING count > 1
`).all();

if (duplicates.length > 0) {
    console.log('WARNING: Duplicates still exist!', duplicates);
} else {
    console.log('No duplicates found.');
}

// 3. Enforce NOT NULL on type (Re-create table)
// We need to do this to prevent future issues.
console.log('Migrating table to enforce NOT NULL on type...');

db.exec('ALTER TABLE user_progress RENAME TO user_progress_temp');

db.exec(`
    CREATE TABLE user_progress (
      user_id TEXT,
      char_id TEXT,
      type TEXT NOT NULL, -- Enforce NOT NULL
      srs_stage INTEGER DEFAULT 0,
      next_review DATETIME,
      last_reviewed DATETIME,
      PRIMARY KEY (user_id, char_id, type),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (char_id) REFERENCES characters(char)
    )
`);

const tempRows = db.prepare('SELECT * FROM user_progress_temp').all() as any[];
const insert = db.prepare(`
    INSERT OR IGNORE INTO user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed)
    VALUES (@user_id, @char_id, @type, @srs_stage, @next_review, @last_reviewed)
`);

const insertMany = db.transaction((rows: any[]) => {
    for (const row of rows) {
        if (row.type) { // Only insert if type is not null (though we deleted nulls, just to be safe)
            insert.run(row);
        }
    }
});

insertMany(tempRows);
console.log(`Migrated ${tempRows.length} rows to new strict table.`);

db.exec('DROP TABLE user_progress_temp');
console.log('Cleanup complete.');
