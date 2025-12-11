const Database = require('better-sqlite3');
const { load } = require('../third_party/esid/js/esid');

const db = new Database(':memory:');
load(db);

try {
    const row = db.prepare('SELECT esid() as id').get();
    console.log('Generated ID:', row.id);
    console.log('Type:', typeof row.id);
} catch (e) {
    console.error('Error calling esid():', e);
}
