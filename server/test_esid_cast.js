const Database = require('better-sqlite3');
const { load } = require('../third_party/esid/js/esid');

const db = new Database(':memory:');
load(db);

try {
    const row = db.prepare('SELECT esid() as id, CAST(esid() AS TEXT) as id_str').get();
    console.log('Raw ID:', row.id);
    console.log('Type:', typeof row.id);
    console.log('String ID:', row.id_str);

    // Check if better-sqlite3 supports BigInt automatically
    const bigIntRow = db.prepare('SELECT 9223372036854775807 as big').get();
    console.log('Max BigInt:', bigIntRow.big);
    console.log('Type:', typeof bigIntRow.big);

    // Test JSON serialization
    BigInt.prototype.toJSON = function () { return this.toString(); };
    console.log('JSON:', JSON.stringify({ id: row.id }));

} catch (e) {
    console.error('Error:', e);
}
