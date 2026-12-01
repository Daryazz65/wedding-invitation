import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const target = process.argv[2] ? resolve(process.argv[2]) : null;
if (!target) throw new Error('Specify the output directory.');
await mkdir(target, { recursive:true });

for (const [source,filename] of [
  ['organizer/index.html','index.html'],
  ['organizer/organizer.css','organizer.css'],
  ['organizer/organizer.js','organizer.js'],
  ['organizer/_headers','_headers'],
  ['rsvp-config.js','rsvp-config.js'],
  ['wedding-api.js','wedding-api.js'],
]) {
  await copyFile(resolve(root,source),resolve(target,filename));
}
