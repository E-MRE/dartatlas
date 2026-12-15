// Offline viewer. Graphs can contain private identifiers and API paths.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {dashboard} from './dashboard.mjs';

const read = file => fs.readFileSync(new URL(file,import.meta.url),'utf8');
export function page(data) {
  // Insert serialized data last. Never treat project text as HTML or a replacement pattern.
  return read('index.html').replace('__APP__',()=>['language','model','paths', 'screens','bookmarks','flowmap','player','explore','values','toolbar','app'].map(n=>read(n+'.js')).join('\n'))
    .replace('__DATA__',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [snapshot, dest, name, traceFile] = process.argv.slice(2);
  if(!dest)throw Error('Usage: node tool/atlas.mjs graph.json NEW_DIRECTORY [project_name] [traces.json]');
  const graph=JSON.parse(fs.readFileSync(snapshot));
  const traces=traceFile?JSON.parse(fs.readFileSync(traceFile)):[];
  if(graph.schema!=='dart_atlas/1'||!Array.isArray(traces))throw Error('Invalid snapshot or traces');
  const data=dashboard(graph,traces,[]);
  const html=page({...data,project:name||'Proje'});
  fs.mkdirSync(dest,{mode:0o700});
  fs.writeFileSync(path.join(dest,'index.html'),html,{flag:'wx',mode:0o600});
  console.log(name,data.nodes.length,'nodes',data.screens.length,'screens',data.flows.length,'API candidates');
}
