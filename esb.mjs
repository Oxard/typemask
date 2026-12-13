import {build} from 'esbuild';import {paperAlias} from './paper-alias.mjs';
const [entry,out]=process.argv.slice(2);
await build({entryPoints:[entry],outfile:out,bundle:true,platform:'node',external:['jsdom','canvas'],plugins:[paperAlias],nodePaths:['/home/user/tmtest/node_modules'],logLevel:'warning'});
