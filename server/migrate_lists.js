const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const { load } = require('../third_party/esid/js/esid');

const dbPath = path.resolve(__dirname, '../hanshi.db');
const db = new Database(dbPath);

// Enable BigInt support
db.defaultSafeIntegers(true);
load(db);

console.log('Starting migration for Word Lists...');

const migrate = db.transaction(() => {
    // 1. Create tables
    console.log('Creating tables...');

    db.exec(`
        CREATE TABLE IF NOT EXISTS word_lists (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT
        );
    `);

    db.exec(`
        CREATE TABLE IF NOT EXISTS word_list_items (
            list_id INTEGER,
            char_id TEXT,
            PRIMARY KEY (list_id, char_id),
            FOREIGN KEY (list_id) REFERENCES word_lists(id),
            FOREIGN KEY (char_id) REFERENCES characters(char)
        );
    `);

    // 2. Create Starter List
    console.log('Creating Starter Vocabulary list...');

    // Check if list exists
    const existing = db.prepare('SELECT id FROM word_lists WHERE name = ?').get('Starter Vocabulary');
    let listId;

    if (existing) {
        listId = existing.id;
        console.log('Starter list already exists:', listId);
    } else {
        listId = db.prepare('SELECT esid()').pluck().get();
        db.prepare('INSERT INTO word_lists (id, name, description) VALUES (?, ?, ?)').run(
            listId,
            'Starter Vocabulary',
            'A comprehensive list of starter characters.'
        );
        console.log('Created Starter list:', listId);
    }

    // 3. Populate from words2.txt
    const wordsPath = path.resolve(__dirname, '../words2.txt');
    if (fs.existsSync(wordsPath)) {
        console.log('Reading words2.txt...');
        const content = fs.readFileSync(wordsPath, 'utf-8');
        const chars = Array.from(new Set(content.match(/[\u4e00-\u9fa5]/g) || []));

        console.log(`Found ${chars.length} unique characters.`);

        const insertChar = db.prepare('INSERT OR IGNORE INTO characters (char) VALUES (?)');
        const insertItem = db.prepare('INSERT OR IGNORE INTO word_list_items (list_id, char_id) VALUES (?, ?)');

        for (const char of chars) {
            insertChar.run(char);
            insertItem.run(listId, char);
        }
        console.log('Populated list items.');
    } else {
        console.log('words2.txt not found, skipping population.');
    }

    console.log('Migration complete.');
});

migrate();
db.close();
