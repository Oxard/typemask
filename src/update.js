// Update check. SOURCE is a GitHub "latest release" API URL (or any JSON with tag_name/version, body/notes, html_url/url).
// Empty SOURCE: the plugin only shows its version. The manifest's networkAccess must allow SOURCE's host.
import {version} from '../package.json';
export const VERSION=version;
export const SOURCE='https://api.github.com/repos/Oxard/typemask/releases/latest';
const parts=v=>String(v||'').replace(/^v/i,'').split(/[.-]/).slice(0,3).map(n=>parseInt(n,10)||0);
export function newer(a,b){const x=parts(a),y=parts(b);for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]>y[i];}return false;}
export async function checkUpdate(fetchFn=(...a)=>fetch(...a),source=SOURCE){
  if(!source)return {configured:false,current:VERSION};
  const r=await fetchFn(source,{headers:{Accept:'application/vnd.github+json'}});
  if(r.status===404)return {configured:true,current:VERSION,latest:VERSION,available:false};
  if(!r.ok)throw Error('Update check failed ('+r.status+').');
  const j=await r.json(),latest=String(j.tag_name||j.version||'').replace(/^v/i,'');
  const asset=(j.assets||[]).find(a=>/\.zip$/i.test(a.name||''));
  return {configured:true,current:VERSION,latest,available:newer(latest,VERSION),notes:String(j.body||j.notes||'').slice(0,2000),url:asset?.browser_download_url||j.html_url||j.url||''};
}
