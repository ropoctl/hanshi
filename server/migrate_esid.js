const Database = require('better-sqlite3');
const path = require('path');
const { load } = require('../third_party/esid/js/esid');

const dbPath = path.resolve(__dirname, '../hanshi.db');
const db = new Database(dbPath);

// Enable BigInt support
db.defaultSafeIntegers(true);

// Load ESID extension
load(db);

console.log('Starting migration to ESID...');

db.pragma('foreign_keys = OFF');

const migrate = db.transaction(() => {
    // 1. Create new tables
    console.log('Creating new tables...');

    db.exec(`
        CREATE TABLE new_users (
            id INTEGER PRIMARY KEY,
            cookie_id TEXT UNIQUE,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);

    db.exec(`
        CREATE TABLE new_user_progress (
            user_id INTEGER,
            char_id TEXT,
            type TEXT NOT NULL,
            srs_stage INTEGER DEFAULT 0,
            next_review DATETIME,
            last_reviewed DATETIME,
            PRIMARY KEY (user_id, char_id, type),
            FOREIGN KEY (user_id) REFERENCES new_users(id),
            FOREIGN KEY (char_id) REFERENCES characters(char)
        );
    `);

    db.exec(`
        CREATE TABLE new_review_history (
            id INTEGER PRIMARY KEY,
            user_id INTEGER,
            char_id TEXT,
            type TEXT,
            grade INTEGER,
            reviewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            srs_stage_before INTEGER,
            srs_stage_after INTEGER,
            FOREIGN KEY(user_id) REFERENCES new_users(id),
            FOREIGN KEY(char_id) REFERENCES characters(char)
        );
    `);

    // 2. Migrate Users
    console.log('Migrating users...');
    const users = db.prepare('SELECT * FROM users').all();
    const userIdMap = new Map(); // old (string) -> new (bigint)

    const insertUser = db.prepare('INSERT INTO new_users (id, cookie_id, created_at) VALUES (?, ?, ?)');
    const getEsid = db.prepare('SELECT esid()').pluck();

    for (const user of users) {
        const newId = getEsid.get();
        // Use the old UUID as the cookie_id
        insertUser.run(newId, user.id, user.created_at);
        userIdMap.set(user.id, newId);
        console.log(`Migrated user ${user.id} -> ${newId}`);
    }

    // 3. Migrate User Progress
    console.log('Migrating user progress...');
    const progress = db.prepare('SELECT * FROM user_progress').all();
    const insertProgress = db.prepare(`
        INSERT INTO new_user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed)
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const p of progress) {
        const newUserId = userIdMap.get(p.user_id);
        if (newUserId) {
            insertProgress.run(newUserId, p.char_id, p.type, p.srs_stage, p.next_review, p.last_reviewed);
        } else {
            console.warn(`Skipping progress for unknown user ${p.user_id}`);
        }
    }

    // 4. Migrate Review History
    console.log('Migrating review history...');
    const history = db.prepare('SELECT * FROM review_history').all();
    const insertHistory = db.prepare(`
        INSERT INTO new_review_history (id, user_id, char_id, type, grade, reviewed_at, srs_stage_before, srs_stage_after)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const h of history) {
        const newUserId = userIdMap.get(h.user_id);
        if (newUserId) {
            const newId = getEsid.get();
            insertHistory.run(newId, newUserId, h.char_id, h.type, h.grade, h.reviewed_at, h.srs_stage_before, h.srs_stage_after);
        } else {
            console.warn(`Skipping history for unknown user ${h.user_id}`);
        }
    }

    // 5. Swap Tables
    console.log('Swapping tables...');
    db.exec('DROP TABLE review_history');
    db.exec('DROP TABLE user_progress');
    db.exec('DROP TABLE users');

    db.exec('ALTER TABLE new_users RENAME TO users');
    db.exec('ALTER TABLE new_user_progress RENAME TO user_progress');
    db.exec('ALTER TABLE new_review_history RENAME TO review_history');

    console.log('Migration complete.');
});

migrate();
db.close();
