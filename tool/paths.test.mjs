import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=n=>readFileSync(new URL(n+'.js',import.meta.url),'utf8');
const {atlasModel,pathFinder}=vm.runInNewContext(source('model')+'\n'+source('paths')+';({atlasModel,pathFinder})');
function example(edges,flows=[],screens=[]){
  const nodes=[{name:'sample.dart',kind:'file',path:'lib/sample.dart',file:0,line:1},
    ...['start','save','save','finish','log','hidden','extra','Store'].map((name,i)=>({
      name,kind:i===7?'class':'method',parent:i===5?8:0,file:0,line:10+i
    }))];
  const model=atlasModel({nodes,edges,flows,screens});
  return pathFinder(model,nodes,flows,screens);
}
const root=[{id:1}];
const ids=path=>Array.from(path,x=>x.id);
test('each kind retains distinct identity and duplicate sites are grouped',()=>{
  const f=example([[1,2,'references',2],[1,8,'creates',4],[1,2,'calls',7],
    [1,2,'calls',8],[1,3,'calls',9],[1,5,'reads',10]]);
  const choices=f.branches(root[0],true);
  assert.deepEqual(ids(choices),[2,3,8,2]);
  assert.equal(choices[0].evidence.length,2);
  assert.deepEqual(ids(f.filtered(choices,'calls','SaVE')),[2,3]);
  assert.deepEqual(ids(f.filtered(choices,'references','')),[2]);
  assert.equal(choices.length,4);
});
test('prefers a longer call chain to a callback and offers alternative first branches',()=>{
  const f=example([[1,4,'references',1],[1,2,'calls',2],[2,4,'calls',3],
    [1,3,'calls',4],[3,5,'calls',5],[5,4,'calls',6]]);
  const paths=f.routes(root,4,f.reachable(root));
  assert.deepEqual(Array.from(paths,ids),[[2,4],[3,5,4],[4]]);
});
test('cycles remain visible for manual inspection but cannot loop in a target path',()=>{
  const f=example([[1,2,'calls',1],[2,1,'calls',2],[2,2,'calls',3],[2,4,'calls',4]]);
  const trail=[...root,f.branches(root[0])[0]];
  assert.deepEqual(ids(f.branches(trail[1])),[1,2,4]);
  assert.deepEqual([...f.reachable(trail).keys()],[4]);
  assert.equal(f.routes(trail,7,f.reachable(trail)).length,0);
});
test('constructing a class does not invoke its methods',()=>{
  const f=example([[1,8,'creates',1],[6,4,'calls',2]]);
  assert.deepEqual([...f.reachable(root).keys()],[8]);
  assert.ok(f.reachable([{id:8}]).has(4));
});
test('a binding can only be followed from the caller providing it',()=>{
  const binding={caller:1,abstract:2,target:4,owner:1,line:8};
  const f=example([[1,2,'calls',3],[3,2,'calls',4]],[
    {entry:1,summary:'POST /x',defaults:[binding],tour:{api:'POST /x',origins:[]}}
  ]);
  const path=f.unwind(f.reachable(root).get(4));
  assert.deepEqual(ids(path),[2,4]);
  assert.equal(path[1].type,'default');
  assert.equal(f.reachable([{id:3}]).has(4),false);
  assert.equal(f.reachable([{id:2}]).has(4),false);
  assert.equal(f.endpoints([...root,...path],new Map())[0].skip,1);
  assert.equal(f.endpoints([...root,{id:3}],new Map()).length,0);
});
test('screen paths use proof, with a separate candidate for each traced origin',()=>{
  const flow={entry:1,summary:'POST /save',defaults:[],tour:{api:'POST /save',
    origins:[{page:8,caller:2,line:8},{page:8,caller:3,line:10}]}};
  const f=example([], [flow],[{page:8,title:'Home',proofs:[{chain:[[2,1,'calls',8]]}]}]);
  const trail=[{id:8}],found=f.reachable(trail);
  assert.equal(found.get(1).item.type,'screen');
  assert.deepEqual(Array.from(f.endpoints(trail,found),x=>x.o.caller),[2,3]);
  assert.equal(f.endpoints([{id:7}],new Map()).length,0);
});
