import db from './src/database';

console.log('--- Checking Schema ---');
const schema = db.prepare("SELECT sql FROM sqlite_master WHERE name='user_progress'").get() as any;
console.log(schema.sql);

console.log('\n--- Checking for Duplicates (User Progress) ---');
const duplicates = db.prepare(`
    SELECT user_id, char_id, type, COUNT(*) as count
    FROM user_progress
    GROUP BY user_id, char_id, type
    HAVING count > 1
`).all();

console.log(`Found ${duplicates.length} duplicate groups.`);
if (duplicates.length > 0) {
    console.log('First 5 duplicates:', duplicates.slice(0, 5));
}

console.log('\n--- Checking specific character "田" ---');
const tian = db.prepare(`
    SELECT user_id, char_id, type, srs_stage, next_review FROM user_progress WHERE char_id = '田'
`).all();
console.log(`Found ${tian.length} entries for 田.`);
console.log(tian);

console.log('\n--- Checking Characters Table for "田" ---');
const tianChar = db.prepare(`
    SELECT char FROM characters WHERE char = '田'
`).all();
console.log(`Found ${tianChar.length} entries in characters table for 田.`);

console.log('\n--- Checking Review Query Results (Simulated) ---');
const userId = db.prepare('SELECT id FROM users LIMIT 1').get() as any;
if (userId) {
    console.log('Using user:', userId.id);
    const dueItems = db.prepare(`
        SELECT c.char, up.type, up.next_review
        FROM user_progress up
        JOIN characters c ON up.char_id = c.char
        WHERE up.user_id = ? AND (up.next_review < ? OR up.next_review IS NULL)
        ORDER BY up.next_review ASC
        LIMIT 20
    `).all(userId.id, Date.now());
    console.log(`Found ${dueItems.length} due items.`);
    console.log(dueItems);
}
