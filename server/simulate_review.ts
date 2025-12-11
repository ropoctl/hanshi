import db from './src/database';

const userId = '8afa7b98-7739-4a52-a321-5fa85b3cfb0c';
console.log('Simulating /review request for user:', userId);

const readItems = db.prepare(`
    SELECT c.*, up.srs_stage, up.last_reviewed, up.type
    FROM user_progress up
    JOIN characters c ON up.char_id = c.char
    WHERE up.user_id = ? AND up.type = 'read' AND (up.next_review < ? OR up.next_review IS NULL)
    ORDER BY up.next_review ASC
    LIMIT 20
`).all(userId, Date.now()) as any[];

const writeItems = db.prepare(`
    SELECT c.*, up.srs_stage, up.last_reviewed, up.type
    FROM user_progress up
    JOIN characters c ON up.char_id = c.char
    WHERE up.user_id = ? AND up.type = 'write' AND (up.next_review < ? OR up.next_review IS NULL)
    ORDER BY up.next_review ASC
    LIMIT 20
`).all(userId, Date.now()) as any[];

console.log(`Fetched ${readItems.length} Read items and ${writeItems.length} Write items.`);

const dueItems = [];
let r = 0, w = 0;
while (dueItems.length < 20 && (r < readItems.length || w < writeItems.length)) {
    if (r < readItems.length) dueItems.push(readItems[r++]);
    if (dueItems.length < 20 && w < writeItems.length) dueItems.push(writeItems[w++]);
}

console.log(`Total items in session: ${dueItems.length}`);
console.log('Items:', dueItems.map(i => `${i.char} (${i.type})`));
