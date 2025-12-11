const db = require('better-sqlite3')('hanshi.db');

const chars = db.prepare('SELECT char, pinyin, meanings, compounds FROM characters ORDER BY rowid DESC LIMIT 5').all();

console.log('Checking last 5 characters:');
chars.forEach(c => {
    console.log(`Char: ${c.char}`);
    console.log(`Pinyin: ${c.pinyin}`);
    console.log(`Meanings: ${c.meanings}`);
    console.log(`Compounds: ${c.compounds}`);
    console.log('---');
});

const total = db.prepare('SELECT COUNT(*) as count FROM characters').get().count;
const withMetadata = db.prepare('SELECT COUNT(*) as count FROM characters WHERE meanings IS NOT NULL').get().count;

console.log(`Total characters: ${total}`);
console.log(`Characters with metadata: ${withMetadata}`);
