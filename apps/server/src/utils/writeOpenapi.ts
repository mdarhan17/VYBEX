import { writeFileSync } from 'node:fs';
await import('../routes/index.js');
const { openapi } = await import('./openapi.js');
writeFileSync(new URL('../../../../docs/openapi.json', import.meta.url), JSON.stringify(openapi(), null, 1) + '\n');
console.log('Wrote docs/openapi.json'); process.exit(0);
