import db from './src/database';

const userId = '8afa7b98-7739-4a52-a321-5fa85b3cfb0c';
console.log('Checking reading items for user:', userId);

const futureReads = db.prepare(`
    SELECT char_id, srs_stage, next_review, 
           datetime(next_review/1000, 'unixepoch', 'localtime') as review_date
    FROM user_progress
    WHERE user_id = ? AND type = 'read'
    ORDER BY next_review ASC
    LIMIT 10
`).all(userId);

console.log('Next 10 Reading Reviews:', futureReads);
