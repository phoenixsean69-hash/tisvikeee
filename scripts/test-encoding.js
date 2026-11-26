const fs=require('node:fs'); const path=require('node:path'); const assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const checks=['App.js',...fs.readdirSync(path.join(root,'src/screens')).filter(x=>x.endsWith('.js')).map(x=>'src/screens/'+x)];
for (const file of checks) {
  const text=fs.readFileSync(path.join(root,file),'utf8');
  assert(!/[\uFFFD\u00C2\u00C3]/.test(text), 'Corrupt string in '+file);
  assert([...text].every(c=>c.charCodeAt(0)<128), 'Non-ASCII UI source label in '+file);
}
console.log('PASS: no non-ASCII characters or mojibake in rendered UI source');
