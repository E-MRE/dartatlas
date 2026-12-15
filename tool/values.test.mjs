import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const valueGraph=vm.runInNewContext(readFileSync(new URL('values.js',import.meta.url),'utf8')+';valueGraph');
function reachable(links,id,back=false){
  const points=Array.from({length:12},(_,i)=>[0,'v'+i,i===6?'object':'local',1]);
  const {ends}=valueGraph({points,links}).paths([{id,stack:[]}],back);
  return new Set(ends.flatMap(x=>Array.from(x.path,s=>s.id)));
}
test('each return belongs to its own call site in either direction',()=>{
  const links=[[0,2,'argument',0,1,1],[1,2,'argument',0,1,2],[2,3,'return',0,2],
    [3,4,'result',0,1,-1],[3,5,'result',0,1,-2]];
  assert.deepEqual(reachable(links,0),new Set([0,2,3,4]));
  assert.deepEqual(reachable(links,5,true),new Set([5,3,2,1]));
});
test('passing an object keeps username out of sibling password reads',()=>{
  const links=[[0,2,'store'],[1,3,'store'],[0,6,'pack'],[1,6,'pack'],[6,7,'argument'],
    [7,8,'property'],[7,9,'property'],[2,8,'read'],[3,9,'read']];
  assert.ok(reachable(links,0).has(8));
  assert.ok(!reachable(links,0).has(9));
  assert.ok(!reachable(links,9,true).has(0));
});
test('a bound receiver only reads its own constructor arguments',()=>{
  const links=[[0,2,'store'],[3,2,'store'],[0,6,'pack'],[6,7,'assign'],[7,8,'property'],[2,8,'read']];
  assert.ok(reachable(links,0).has(8));
  assert.ok(!reachable(links,3).has(8));
  assert.ok(!reachable(links,8,true).has(3));
});
test('inferred branches keep evidence, stop cycles and respect the source filter',()=>{
  const points=[0,1,2].map(i=>[i,'v'+i,'local',i+1]);
  const links=[[0,1,'callback',0,2],[1,0,'return',1,3],[1,2,'state',2,4]];
  const graph=valueGraph({points,links},i=>i!==2);
  const {ends}=graph.paths([{id:0,stack:[]}],false);
  assert.equal(ends.length,1);
  assert.equal(ends[0].stop,'cycle');
  assert.equal(ends[0].path[1].inferred,true);
  assert.equal(ends[0].path[1].edge[4],2);
});
test('JSON stays filterable while a serialized body continues to the API',()=>{
  const points=['field','json','collection','return','call','api'].map((kind,i)=>[0,'v'+i,kind,1]);
  const links=[[0,1,'serialize'],[1,2,'pack'],[2,3,'return'],[3,4,'result',0,1,-1],[4,5,'request']];
  const graph=valueGraph({points,links});
  const paths=(id,back)=>Array.from(graph.paths([{id,stack:[]}],back).ends,
    x=>Array.from(x.path,s=>s.id));
  assert.deepEqual(paths(0,false),[[0,1],[0,1,2,3,4,5]]);
  assert.deepEqual(paths(5,true),[[5,4,3,2,1],[5,4,3,2,1,0]]);
});
test('a JSON round trip preserves the key in either direction',()=>{
  const points=['name','password','map','name','password'].map((key,i)=>[0,key,i===2?'collection':'json',1]);
  const links=[[0,2,'pack'],[1,2,'pack'],[2,3,'property'],[2,4,'property']];
  const graph=valueGraph({points,links});
  for(const [id,back,target] of [[0,false,3],[3,true,0]]){
    const {ends}=graph.paths([{id,stack:[]}],back);
    assert.deepEqual(Array.from(ends,x=>x.path.at(-1).id),[target]);
  }
});

const {journeyWords,journeyGroups}=vm.runInNewContext(
  readFileSync(new URL('values.js',import.meta.url),'utf8')+';({journeyWords,journeyGroups})');
test('friendly search labels keep unknown and non-Latin identifiers usable',()=>{
  assert.equal(journeyWords('LoginPage',true),'Giriş');
  assert.equal(journeyWords('_phoneController.text',true),'Telefon');
  assert.equal(journeyWords('_phoneController.text',false),'Phone');
  assert.equal(journeyWords('注文番号',true),'注文番号');
  assert.equal(journeyWords('UnlistedName',true),'Unlisted Name');
});
test('group by destination identity, retain variants, and separate truncated paths',()=>{
  const points=[[0,'x','local'],[1,'name','json'],[2,'name','json'],[3,'body','api']];
  const path=(id,stop='')=>({path:[{id:0},{id}],stop});
  const items=[path(1),path(2),path(1),path(3),path(1,'cycle')];
  const groups=journeyGroups(items,points,false);
  assert.deepEqual(Array.from(groups,g=>[g.type,g.last,g.paths.length]),
    [['api',3,1],['json',1,2],['json',2,1],['partial',1,1]]);
  assert.equal(groups[1].paths[1],items[2]);
  assert.equal(journeyGroups(items,points,true)[0].type,'source');
  assert.equal(journeyGroups([{path:[{id:0}]}],points,true).length,0);
});

test('open a supported direction, keeping user preference when both exist',()=>{
  const points=[0,1,2,3].map(i=>[i,'item','local',1]);
  const links=[[0,1,'assign',0],[1,2,'assign',1],[3,0,'assign',3]];
  const graph=valueGraph({points,links},i=>i!==3);
  assert.equal(graph.direction(0,true),false);
  assert.equal(graph.direction(1),false);
  assert.equal(graph.direction(1,true),true);
  assert.equal(graph.direction(2),true);
  assert.equal(graph.direction(3),null);
});
test('very broad searches preserve evidence without inventing a destination',()=>{
  const points=Array.from({length:3002},()=>[0,'item','local',1]);
  const links=points.slice(1).map((_,i)=>[0,i+1,'assign',0]);
  const {ends,truncated}=valueGraph({points,links}).paths([{id:0,stack:[]}],false);
  assert.ok(truncated);
  assert.ok(ends.length>0&&ends.length<=160);
  assert.ok(ends.every(x=>x.stop==='limit'&&x.path.length===2));
});
test('show a resolved use before a callback with an unknown target',()=>{
  const points=[[0,'orders','parameter'],[1,'condition','callback'],[2,'view','object']];
  const paths=[{path:[{id:0},{id:1}]},{path:[{id:0},{id:1},{id:2}]}];
  assert.deepEqual(Array.from(journeyGroups(paths,points,false),g=>g.last),[2,1]);
});
