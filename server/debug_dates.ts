import db from './src/database';

console.log('--- Checking Next Review Dates (All Users) ---');
const users = db.prepare('SELECT id FROM users').all() as any[];

for (const user of users) {
    console.log('\nUser:', user.id);

    const stats = db.prepare(`
        SELECT type, COUNT(*) as count
        FROM user_progress
        WHERE user_id = ? AND (next_review < ? OR next_review IS NULL)
        GROUP BY type
    `).all(user.id, Date.now());

    console.log('Overdue/New Items Stats:', stats);

    const top20 = db.prepare(`
        SELECT type, next_review
        FROM user_progress
        WHERE user_id = ? AND (next_review < ? OR next_review IS NULL)
        ORDER BY next_review ASC
        LIMIT 20
    `).all(user.id, Date.now());

    console.log('Top 20 items by date:', top20);
}
