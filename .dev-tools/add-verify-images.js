/* Add the image and typography regression suite to the npm scripts. */
const fs = require('fs');
const path = require('path');

const pkgPath = path.join(__dirname, '..', 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

pkg.scripts['verify:images'] = 'node .dev-tools/verify-images.js http://127.0.0.1:8899/';

if (!pkg.scripts.verify.includes('verify:images')) {
  pkg.scripts.verify = pkg.scripts.verify.replace(
    'npm run verify:fonts &&',
    'npm run verify:fonts && npm run verify:images &&'
  );
}

fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

console.log('verify chain:\n  ' + pkg.scripts.verify);
console.log('\nscripts:');
Object.keys(pkg.scripts).forEach(k => console.log('  ' + k));
