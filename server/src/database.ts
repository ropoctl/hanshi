import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.resolve(__dirname, '../../hanshi.db');
const db = new Database(dbPath);

export function initDatabase() {
  // Users table
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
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
      user_id TEXT,
      char_id TEXT,
      srs_stage INTEGER DEFAULT 0,
      next_review DATETIME,
      last_reviewed DATETIME,
      PRIMARY KEY (user_id, char_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (char_id) REFERENCES characters(char)
    )
  `);

  // Review History table
  db.exec(`
    CREATE TABLE IF NOT EXISTS review_history(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      char_id TEXT,
      grade INTEGER,
      reviewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      srs_stage_before INTEGER,
      srs_stage_after INTEGER,
      FOREIGN KEY(user_id) REFERENCES users(id),
      FOREIGN KEY(char_id) REFERENCES characters(char)
    )
    `);

  console.log('Database initialized');
}

export default db;
