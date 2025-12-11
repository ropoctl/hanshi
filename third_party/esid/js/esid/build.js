const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const srcDir = path.resolve(__dirname, '../../sqlite_esid/src');
const srcFile = path.join(srcDir, 'esid.c');
const outDir = __dirname;
const isMac = os.platform() === 'darwin';
const outFile = path.join(outDir, isMac ? 'esid.dylib' : 'esid.so');

console.log('Compiling esid extension with GCC...');

let cmd;
if (isMac) {
    // On macOS we need -undefined dynamic_lookup to link against the host's SQLite symbols
    cmd = `gcc -shared -fPIC -O3 -undefined dynamic_lookup -I "${srcDir}" "${srcFile}" -o "${outFile}"`;
} else {
    // On Linux, -fPIC is standard for shared objects
    cmd = `gcc -shared -fPIC -O3 -I "${srcDir}" "${srcFile}" -o "${outFile}"`;
}

try {
    execSync(cmd, { stdio: 'inherit' });
    console.log(`Successfully compiled to ${outFile}`);
} catch (e) {
    console.error('Compilation failed:', e);
    process.exit(1);
}
