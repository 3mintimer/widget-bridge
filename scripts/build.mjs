import { mkdir, readFile, copyFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';
import { agentGuideHtml } from './agent-guide.mjs';
import { displaySample } from '../shared/sample.js';

const preview = process.argv.includes('--preview');
const bridgeUrl = process.env.BRIDGE_URL || (preview ? 'https://widget-bridge.invalid' : '');
const endpoint = URL.parse(bridgeUrl);
if (!endpoint || endpoint.protocol !== 'https:' || endpoint.href !== `${endpoint.origin}/` || (!preview && endpoint.hostname.endsWith('.invalid'))) {
  throw new Error('Set BRIDGE_URL to the deployed HTTPS origin, or use --preview for a local packaging check.');
}
const origin = endpoint.origin;
const readJson = async path => JSON.parse(await readFile(path, 'utf8'));
const writeJson = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');
const manifest = await readJson('plugin/widget/manifest.json');
const app = await readJson('plugin/app.json');
const packageJson = await readJson('package.json');
if (packageJson.version !== app.version) throw new Error('App and package versions must match.');
app.permissions.find(permission => permission.name === 'network').whitelist = [origin];
manifest.data.endpoint = `${origin}/v1/widget`;
manifest.data.request.url = manifest.data.endpoint;
manifest.notify.endpoint = `${origin}/v1/notifications`;
const previewWidget = displaySample('en', 'thumbnails').widget;
manifest.defaultData.response.detailTitle = previewWidget.expanded.title ?? previewWidget.title;
for (const [index, item] of previewWidget.card.items.entries()) {
  manifest.defaultData.response[`thumb${index + 1}`] = item.image;
  // A valid transparent image keeps the offline Expanded preview text-only.
  manifest.defaultData.response[`detailThumb${index + 1}`] = 'iVBORw0KGgoAAAANSUhEUgAAABwAAAAcCAYAAAByDd+UAAAAGklEQVR42u3BMQEAAADCoPVPbQhfoAAAAH4DDFwAAS4EN7cAAAAASUVORK5CYII=';
}
for (const [index, text] of previewWidget.expanded.items.entries()) {
  manifest.defaultData.response[`detail${index + 1}`] = text;
}

await build({
  configFile: false,
  root: 'plugin',
  base: './',
  publicDir: false,
  build: { outDir: '../dist', emptyOutDir: true },
  define: { BRIDGE_ORIGIN: JSON.stringify(origin) },
});
await mkdir('dist/widget', { recursive: true });
await Promise.all([
  writeJson('dist/app.json', app),
  writeFile('dist/agent-guide.html', agentGuideHtml(origin)),
  writeJson('dist/widget/manifest.json', manifest),
  copyFile('plugin/widget/layout.json', 'dist/widget/layout.json'),
]);
