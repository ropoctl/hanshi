import Database from 'better-sqlite3';
import path from 'path';
import { load } from '../../third_party/esid/js/esid';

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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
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
      description TEXT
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
}

export default db;
