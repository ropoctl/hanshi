const path = require('path');
const os = require('os');

function load(db) {
    const isMac = os.platform() === 'darwin';
    // SQLite often appends the extension automatically.
    // If we pass the full path without extension, it might try appending .so or .dylib.
    // However, better-sqlite3 might pass it exactly.
    // The error "esid.so.so" suggests we provided "esid.so" and it appended ".so".
    // So let's provide the path WITHOUT extension.

    // But wait, on Mac it might be .dylib.
    // If we strip extension, does it try .dylib on Mac?
    // Let's try passing the path without extension.

    const extPath = path.join(__dirname, 'esid');
    db.loadExtension(extPath);
}

module.exports = { load };
