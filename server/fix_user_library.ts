import db from './src/database';

const userId = '8afa7b98-7739-4a52-a321-5fa85b3cfb0c';
console.log('Adding unassigned characters for user:', userId);

const allChars = db.prepare('SELECT char FROM characters').all() as { char: string }[];
console.log(`Total characters in library: ${allChars.length}`);

const insert = db.prepare(`
    INSERT OR IGNORE INTO user_progress (user_id, char_id, type, srs_stage, next_review, last_reviewed)
    VALUES (?, ?, ?, 0, ?, ?)
`);

const now = Date.now();
let added = 0;

const insertMany = db.transaction((chars: { char: string }[]) => {
    for (const c of chars) {
        // Insert Read track
        let result = insert.run(userId, c.char, 'read', now, now);
        if (result.changes > 0) added++;

        // Insert Write track
        result = insert.run(userId, c.char, 'write', now, now);
        if (result.changes > 0) added++;
    }
});

insertMany(allChars);
console.log(`Added ${added} new progress entries.`);
