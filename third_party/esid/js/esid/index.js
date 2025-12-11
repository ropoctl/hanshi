const path = require('path');
const os = require('os');

function load(db) {
    const isMac = os.platform() === 'darwin';
    const extName = isMac ? 'esid.dylib' : 'esid.so';
    const extPath = path.join(__dirname, extName);

    db.loadExtension(extPath);
}

module.exports = { load };
