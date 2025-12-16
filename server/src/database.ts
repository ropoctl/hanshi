import Database from 'better-sqlite3';
import path from 'path';
import { load } from 'sqlite-esid';

const dbPath = path.resolve(__dirname, '../../hanshi.db');
const db = new Database(dbPath);

// Enable BigInt support for ESID
db.defaultSafeIntegers(true);
load(db);

// Patch BigInt serialization for JSON
(BigInt.prototype as any).toJSON = function () { return this.toString(); };

export function initDatabase() {
  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      cookie_id TEXT UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      is_admin INTEGER DEFAULT 0
    )
  `);

  // Characters table
  db.exec(`
    CREATE TABLE IF NOT EXISTS characters (
      char TEXT PRIMARY KEY,
      pinyin JSON,
      meanings JSON,
      compounds JSON,
      strokes_data TEXT
    )
  `);

  // User Progress table
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_progress (
      user_id INTEGER,
      char_id TEXT,
      type TEXT NOT NULL,
      srs_stage INTEGER DEFAULT 0,
      next_review DATETIME,
      last_reviewed DATETIME,
      stability REAL,
      difficulty REAL,
      PRIMARY KEY (user_id, char_id, type),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (char_id) REFERENCES characters(char)
    )
  `);

  // Review History table
  db.exec(`
    CREATE TABLE IF NOT EXISTS review_history(
      id INTEGER PRIMARY KEY,
      user_id INTEGER,
      char_id TEXT,
      type TEXT,
      grade INTEGER,
      reviewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      srs_stage_before INTEGER,
      srs_stage_after INTEGER,
      stability REAL,
      difficulty REAL,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(char_id) REFERENCES characters(char)
    )
    `);

  // Word Lists table
  db.exec(`
    CREATE TABLE IF NOT EXISTS word_lists (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      owner_id INTEGER REFERENCES users(id),
      is_public INTEGER DEFAULT 0
    )
  `);

  // Word List Items table
  db.exec(`
    CREATE TABLE IF NOT EXISTS word_list_items (
      list_id INTEGER,
      char_id TEXT,
      PRIMARY KEY (list_id, char_id),
      FOREIGN KEY (list_id) REFERENCES word_lists(id),
      FOREIGN KEY (char_id) REFERENCES characters(char)
    )
  `);

  // Sessions table
  db.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
            cookie_id TEXT PRIMARY KEY,
            user_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

  // Auth Tokens table (for QR sync)
  db.exec(`
        CREATE TABLE IF NOT EXISTS auth_tokens (
            token TEXT PRIMARY KEY,
            user_id INTEGER,
            expires_at DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);

  console.log('Database initialized');
  migrateSchema();
}

function migrateSchema() {
  // ... existing migrations ...
  // Check for missing columns in users
  try {
    const userCols = db.prepare("PRAGMA table_info(users)").all() as any[];
    if (!userCols.find(c => c.name === 'is_admin')) {
      console.log('Migrating users table: adding is_admin');
      db.prepare("ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0").run();
    }
  } catch (e) {
    console.error('Migration error (users):', e);
  }

  // Migrate legacy cookie_id to sessions
  try {
    const legacyUsers = db.prepare("SELECT id, cookie_id FROM users WHERE cookie_id IS NOT NULL").all() as any[];
    const insertSession = db.prepare("INSERT OR IGNORE INTO sessions (cookie_id, user_id) VALUES (?, ?)");

    if (legacyUsers.length > 0) {
      console.log(`Migrating ${legacyUsers.length} legacy users to sessions...`);
      const transaction = db.transaction((users) => {
        for (const u of users) {
          insertSession.run(u.cookie_id, u.id);
        }
      });
      transaction(legacyUsers);
    }
  } catch (e) {
    console.error('Migration error (sessions):', e);
  }

  // ... rest of migrations ...

  // Check for missing columns in word_lists
  try {
    const listCols = db.prepare("PRAGMA table_info(word_lists)").all() as any[];
    if (!listCols.find(c => c.name === 'owner_id')) {
      console.log('Migrating word_lists table: adding owner_id');
      db.prepare("ALTER TABLE word_lists ADD COLUMN owner_id INTEGER REFERENCES users(id)").run();
    }
    if (!listCols.find(c => c.name === 'is_public')) {
      console.log('Migrating word_lists table: adding is_public');
      db.prepare("ALTER TABLE word_lists ADD COLUMN is_public INTEGER DEFAULT 0").run();
    }
  } catch (e) {
    console.error('Migration error (word_lists):', e);
  }

  // Check for missing columns in user_progress (FSRS)
  try {
    const progCols = db.prepare("PRAGMA table_info(user_progress)").all() as any[];
    if (!progCols.find(c => c.name === 'stability')) {
      console.log('Migrating user_progress table: adding stability');
      db.prepare("ALTER TABLE user_progress ADD COLUMN stability REAL").run();
    }
    if (!progCols.find(c => c.name === 'difficulty')) {
      console.log('Migrating user_progress table: adding difficulty');
      db.prepare("ALTER TABLE user_progress ADD COLUMN difficulty REAL").run();
    }

    // Check for missing columns in review_history (Smart Queue)
    try {
      const histCols = db.prepare("PRAGMA table_info(review_history)").all() as any[];
      if (!histCols.find(c => c.name === 'stability')) {
        console.log('Migrating review_history table: adding stability');
        db.prepare("ALTER TABLE review_history ADD COLUMN stability REAL").run();
      }
      if (!histCols.find(c => c.name === 'difficulty')) {
        console.log('Migrating review_history table: adding difficulty');
        db.prepare("ALTER TABLE review_history ADD COLUMN difficulty REAL").run();
      }
    } catch (e) {
      console.error('Migration error (review_history):', e);
    }

    // Data Migration: Populate NULL stability/difficulty
    const needsMigration = db.prepare("SELECT count(*) as count FROM user_progress WHERE stability IS NULL").get() as any;
    if (needsMigration.count > 0) {
      console.log(`Migrating ${needsMigration.count} rows to FSRS...`);
      const rows = db.prepare("SELECT user_id, char_id, type, srs_stage FROM user_progress WHERE stability IS NULL").all() as any[];

      const update = db.prepare("UPDATE user_progress SET stability = ?, difficulty = ? WHERE user_id = ? AND char_id = ? AND type = ?");

      const transaction = db.transaction((items) => {
        for (const row of items) {
          // Approximate stability based on SRS stage (Exponential backoff)
          // Stage 0: New -> S=0
          // Stage 1: 1d -> S=1
          // Stage 2: 3d -> S=3
          // Stage 3: 7d -> S=7
          // Stage 4: 14d -> S=14
          // ...
          let s = 0;
          const stage = Number(row.srs_stage);
          if (stage > 0) {
            // Simple approximation: 2^(stage-1) * 1.5 roughly? 
            // Let's just use a simple mapping that feels right for "days".
            // 1, 3, 7, 14, 30, 60...
            if (stage === 1) s = 1;
            else if (stage === 2) s = 3;
            else if (stage === 3) s = 7;
            else s = 7 * Math.pow(2, stage - 3);
          }

          // Default difficulty to 5.0 (middle of 1-10)
          const d = 5.0;

          update.run(s, d, row.user_id, row.char_id, row.type);
        }
      });

      transaction(rows);
      console.log("FSRS Data Migration complete.");
    }

  } catch (e) {
    console.error('Migration error (user_progress):', e);
  }
}

export default db;
