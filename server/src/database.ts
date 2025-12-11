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

  console.log('Database initialized');
  migrateSchema();
}

function migrateSchema() {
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
}

export default db;
