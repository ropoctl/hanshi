import db from './src/database';

console.log('Starting migration to separate Read/Write tracks...');

// 1. Rename old tables
try {
    db.exec('ALTER TABLE user_progress RENAME TO user_progress_old');
    console.log('Renamed user_progress -> user_progress_old');
} catch (e) {
    console.log('user_progress_old might already exist or user_progress missing');
}

try {
    db.exec('ALTER TABLE review_history RENAME TO review_history_old');
    console.log('Renamed review_history -> review_history_old');
} catch (e) {
    console.log('review_history_old might already exist or review_history missing');
}

// 2. Create new tables
db.exec(`
    CREATE TABLE IF NOT EXISTS user_progress (
      user_id TEXT,
      char_id TEXT,
      type TEXT, -- 'read' or 'write'
      srs_stage INTEGER DEFAULT 0,
      next_review DATETIME,
      last_reviewed DATETIME,
      PRIMARY KEY (user_id, char_id, type),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (char_id) REFERENCES characters(char)
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS review_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      char_id TEXT,
      type TEXT, -- 'read' or 'write'
      grade INTEGER,
      reviewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      srs_stage_before INTEGER,
      srs_stage_after INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (char_id) REFERENCES characters(char)
    )
`);

console.log('Created new tables.');

// 3. Migrate Data
// We will migrate existing progress to 'read' track.
// We will also initialize 'write' track for all these items with 0 progress.

const oldProgress = db.prepare('SELECT * FROM user_progress_old').all() as any[];
const insert = db.prepare(`
    INSERT OR IGNORE INTO user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed)
    VALUES (@user_id, @char_id, @type, @srs_stage, @next_review, @last_reviewed)
`);

const insertMany = db.transaction((rows: any[]) => {
    for (const row of rows) {
        // 1. Migrate as READ
        insert.run({
            user_id: row.user_id,
            char_id: row.char_id,
            type: 'read',
            srs_stage: row.srs_stage,
            next_review: row.next_review,
            last_reviewed: row.last_reviewed
        });

        // 2. Initialize WRITE (fresh start)
        // Or should we copy progress? Writing is harder, so starting fresh or at a discount is better.
        // Let's start fresh (stage 0) but make it due now.
        insert.run({
            user_id: row.user_id,
            char_id: row.char_id,
            type: 'write',
            srs_stage: 0,
            next_review: Date.now(), // Due immediately
            last_reviewed: null
        });
    }
});

if (oldProgress.length > 0) {
    insertMany(oldProgress);
    console.log(`Migrated ${oldProgress.length} items to Read/Write tracks.`);
}

// Migrate History (Assume all old history was 'read' or mixed? Let's label it 'read' for safety)
let oldHistory: any[] = [];
try {
    oldHistory = db.prepare('SELECT * FROM review_history_old').all() as any[];
} catch (e) {
    console.log('No old review history found to migrate.');
}
const insertHistory = db.prepare(`
    INSERT INTO review_history (id, user_id, char_id, type, grade, reviewed_at, srs_stage_before, srs_stage_after)
    VALUES (@id, @user_id, @char_id, 'read', @grade, @reviewed_at, @srs_stage_before, @srs_stage_after)
`);

const insertManyHistory = db.transaction((rows: any[]) => {
    for (const row of rows) {
        insertHistory.run(row);
    }
});

if (oldHistory.length > 0) {
    insertManyHistory(oldHistory);
    console.log(`Migrated ${oldHistory.length} history items.`);
}

console.log('Migration complete.');
