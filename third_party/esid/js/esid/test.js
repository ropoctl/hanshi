const Database = require('better-sqlite3');
const { load } = require('./index.js');
const assert = require('assert');

console.log('Running tests...');

const db = new Database(':memory:');
db.defaultSafeIntegers(true);
load(db);

db.exec("CREATE TABLE items (id INT PRIMARY KEY DEFAULT (esid()), name TEXT)");
db.exec("INSERT INTO items (name) VALUES ('a')");
db.exec("INSERT INTO items (name) VALUES ('b')");

const rows = db.prepare("SELECT * FROM items").all();
console.log('Rows:', rows);

assert.strictEqual(rows.length, 2);
assert.ok(typeof rows[0].id === 'bigint');
// Check that ID is large (greater than 2^40 approx, Twitter epoch is 2010)
assert.ok(rows[0].id > 1000000000000n);
assert.ok(rows[0].id < rows[1].id);

console.log('Tests passed!');
