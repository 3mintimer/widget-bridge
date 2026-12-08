import { mkdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

await import('./build.mjs');

const app = JSON.parse(await readFile('dist/app.json', 'utf8'));
const sdk = JSON.parse(await readFile('package.json', 'utf8')).dependencies['@evenrealities/even_hub_sdk'];
const preview = process.argv.includes('--preview') || new URL(app.permissions[0].whitelist[0]).hostname.endsWith('.invalid');
const output = `artifacts/widget-bridge-${app.version}${preview ? '-local-validation' : ''}.ehpk`;
await mkdir('artifacts', { recursive: true });
const result = spawnSync('evenhub', ['pack', 'dist/app.json', 'dist', '-o', output, '--sdk-ver', sdk, '--json'], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
