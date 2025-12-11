const Database = require('better-sqlite3');
const { load } = require('../third_party/esid/js/esid');

const db = new Database(':memory:');
db.defaultSafeIntegers(true); // Enable BigInt support
load(db);

try {
    const row = db.prepare('SELECT esid() as id, CAST(esid() AS TEXT) as id_str').get();
    console.log('Raw ID:', row.id);
    console.log('Type:', typeof row.id);
    console.log('String ID:', row.id_str);

    if (row.id.toString() === row.id_str) {
        console.log('SUCCESS: Precision preserved');
    } else {
        console.log('FAILURE: Precision lost');
    }

    // Test JSON serialization
    BigInt.prototype.toJSON = function () { return this.toString(); };
    console.log('JSON:', JSON.stringify({ id: row.id }));

} catch (e) {
    console.error('Error:', e);
}
