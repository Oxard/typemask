// npm run release → Typemask-v<version>.zip with manifest.json and dist/, ready to attach to a GitHub release.
import {readFile,writeFile} from 'node:fs/promises';import {zipSync} from 'fflate';
const pkg=JSON.parse(await readFile('package.json','utf8')),root='Typemask-v'+pkg.version+'/';
const files={};for(const f of ['manifest.json','dist/code.js','dist/ui.html'])files[root+f]=new Uint8Array(await readFile(f));
await writeFile('Typemask-v'+pkg.version+'.zip',zipSync(files));console.log('Typemask-v'+pkg.version+'.zip');
