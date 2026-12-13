import {build} from 'esbuild';
import {paperAlias} from './paper-alias.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
await mkdir('dist',{recursive:true});
await build({entryPoints:['src/code.js'],outfile:'dist/code.js',bundle:true,target:'es2017'});
const ui=await build({entryPoints:['src/ui.js'],bundle:true,write:false,minify:true,target:'es2019',define:{'process.env.NODE_ENV':'"production"'},plugins:[paperAlias],external:['jsdom','canvas','./node/self.js','./node/extend.js']});
const html=await readFile('src/ui.html','utf8');
await writeFile('dist/ui.html',html.replace('<!--APP-->',()=>'<script>'+ui.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script>'));
