'use strict';
// Fail installation if a pinned version, a patch or a transitive copy is lost.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const manifest = require('./patch-manifest.json');
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
let checked = 0;
for (const [name, spec] of Object.entries(manifest)) {
  const copies = Object.entries(lock.packages).filter(([location]) =>
    location === `node_modules/${name}` || location.endsWith(`/node_modules/${name}`));
  if (!copies.length) throw new Error(`Missing security dependency: ${name}`);
  for (const [location, entry] of copies) {
    const directory = path.join(root, location);
    const installed = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
    if (entry.version !== spec.version || installed.version !== spec.version) {
      throw new Error(`Review security patch before changing ${name}@${installed.version}`);
    }
    for (const [file, expected] of Object.entries(spec.files)) {
      // Git/platform line endings must not invalidate an otherwise identical patch.
      const source = fs.readFileSync(path.join(directory, file), 'utf8').replace(/\r\n/g, '\n');
      const hash = crypto.createHash('sha256').update(source).digest('hex');
      if (hash !== expected) throw new Error(`Security patch missing or modified: ${location}/${file}`);
      checked++;
    }
  }
}
console.log(`Security patches verified: ${checked} files across all locked copies.`);
