// paperjs-offset imports 'paper'; point it at the same paper-core copy TypeMask uses.
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
export const paperAlias={name:'paper-alias',setup(b){b.onResolve({filter:/^paper$/},()=>({path:require.resolve('paper/dist/paper-core.js')}));}};
