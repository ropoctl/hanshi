import db from './src/database';

const userId = '8afa7b98-7739-4a52-a321-5fa85b3cfb0c';
console.log('Checking assignments for user:', userId);

const totalChars = db.prepare('SELECT COUNT(*) as count FROM characters').get() as any;
console.log(`Total characters in DB: ${totalChars.count}`);

const userStats = db.prepare(`
    SELECT type, COUNT(*) as count 
    FROM user_progress 
    WHERE user_id = ? 
    GROUP BY type
`).all(userId);
console.log('User Progress Stats:', userStats);

// Check for mismatches (Write exists but Read doesn't)
const missingRead = db.prepare(`
    SELECT w.char_id 
    FROM user_progress w
    LEFT JOIN user_progress r ON w.user_id = r.user_id AND w.char_id = r.char_id AND r.type = 'read'
    WHERE w.user_id = ? AND w.type = 'write' AND r.char_id IS NULL
`).all(userId);

console.log(`Chars with Write but NO Read: ${missingRead.length}`);
if (missingRead.length > 0) console.log(missingRead);

// Check for unassigned characters (In DB but not in User Progress)
const unassigned = db.prepare(`
    SELECT c.char 
    FROM characters c
    LEFT JOIN user_progress up ON c.char = up.char_id AND up.user_id = ?
    WHERE up.char_id IS NULL
`).all(userId);

console.log(`Unassigned characters: ${unassigned.length}`);
if (unassigned.length > 0) console.log(unassigned.slice(0, 10));
