import db from './src/database';

console.log('--- Debugging User Reviews (All Users) ---');
const users = db.prepare('SELECT id FROM users').all() as any[];

for (const user of users) {
    console.log('\nUser ID:', user.id);
    const now = Date.now();

    const readCount = db.prepare(`
        SELECT COUNT(*) as count
        FROM user_progress
        WHERE user_id = ? AND type = 'read' AND (next_review < ? OR next_review IS NULL)
    `).get(user.id, now) as any;

    const writeCount = db.prepare(`
        SELECT COUNT(*) as count
        FROM user_progress
        WHERE user_id = ? AND type = 'write' AND (next_review < ? OR next_review IS NULL)
    `).get(user.id, now) as any;

    console.log(`Due Reading Items: ${readCount.count}`);
    console.log(`Due Writing Items: ${writeCount.count}`);

    const totalRead = db.prepare("SELECT COUNT(*) as count FROM user_progress WHERE user_id = ? AND type = 'read'").get(user.id) as any;
    const totalWrite = db.prepare("SELECT COUNT(*) as count FROM user_progress WHERE user_id = ? AND type = 'write'").get(user.id) as any;
    console.log(`Total Reading Items: ${totalRead.count}`);
    console.log(`Total Writing Items: ${totalWrite.count}`);
}
