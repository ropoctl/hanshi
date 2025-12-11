const Database = require('better-sqlite3');
const { load } = require('sqlite-esid');

console.log('Opening database...');
const db = new Database(':memory:');

console.log('Loading extension...');
try {
    load(db);
    console.log('Extension loaded successfully.');

    // Test usage
    db.exec("CREATE TABLE test (id INTEGER PRIMARY KEY, esid INT DEFAULT (esid()));");
    db.exec("INSERT INTO test (id) VALUES (NULL);");
    const row = db.prepare("SELECT * FROM test").get();
    console.log('Row:', row);

} catch (e) {
    console.error('Failed to load extension:', e);
    process.exit(1);
}
