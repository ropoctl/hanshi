const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve(__dirname, '../hanshi.db');
const db = new Database(dbPath);

console.log('Starting migration for Permissions...');

const migrate = db.transaction(() => {
    // 1. Add is_admin to users
    try {
        db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0');
        console.log('Added is_admin to users.');
    } catch (e) {
        console.log('is_admin column likely exists, skipping.');
    }

    // 2. Add owner_id and is_public to word_lists
    try {
        db.exec('ALTER TABLE word_lists ADD COLUMN owner_id INTEGER REFERENCES users(id)');
        console.log('Added owner_id to word_lists.');
    } catch (e) {
        console.log('owner_id column likely exists, skipping.');
    }

    try {
        db.exec('ALTER TABLE word_lists ADD COLUMN is_public INTEGER DEFAULT 0');
        console.log('Added is_public to word_lists.');
    } catch (e) {
        console.log('is_public column likely exists, skipping.');
    }

    // 3. Update Starter List to be public
    db.prepare("UPDATE word_lists SET is_public = 1 WHERE name = 'Starter Vocabulary'").run();
    console.log('Updated Starter Vocabulary to be public.');

    // 4. Make all current users admins (for dev convenience, or just the first one?)
    // Let's make ALL current users admins so the dev user can test.
    db.prepare('UPDATE users SET is_admin = 1').run();
    console.log('Made all existing users admins.');
});

migrate();
db.close();
