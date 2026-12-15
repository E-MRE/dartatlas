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
test('screen endpoints retain a manual prefix and distinct directed proofs',()=>{
  const routes=vm.runInNewContext(source('paths')+';screenPaths');
  const exits=id=>({1:[2,4],2:[1,3,5],3:[4],5:[4]}[id]||[]).map(to=>({id:to,evidence:[[id,to,'creates',7]]}));
  const prefix=[{id:1},exits(1)[0]];
  const paths=routes(prefix,4,exits);
  assert.deepEqual(Array.from(paths,ids),[[3,4],[5,4]]);
  assert.equal(paths[0][1].evidence[0][0],3);
  assert.equal(routes(prefix,1,exits).length,0);
  assert.equal(routes([{id:4}],1,exits).length,0);
});
const {triggerPaths}=vm.runInNewContext(source('screens')+';({triggerPaths})');
test('two widgets on one line keep their bindings and service origins separate',()=>{
  const nodes=[{name:'Page'},{name:'Button'},{name:'build',parent:0},{name:'build',parent:1},
    {kind:'field',parent:1},{kind:'method',parent:0},{kind:'method',parent:0}];
  const m={members:id=>id===0?[2,5,6]:[3,4],outgoing:new Map()};
  const site=(column,target)=>({kind:'site',owner:2,type:1,line:6,column,bindings:[
    {target:4,line:6,events:[{kind:'reference',target,line:6}]}]});
  const hints=[site(1,5),site(31,6),
    {kind:'site',owner:3,line:10,bindings:[{name:'onPressed',trigger:true,line:11,events:[
      {kind:'call',target:4,line:11,conditional:true}]}]},
    {kind:'handler',owner:5,events:[{kind:'call',target:6,line:18}]},
    {kind:'handler',owner:6,events:[{kind:'call',target:6,line:19}]}];
  const tours=[{f:{entry:6},o:{caller:5,line:18}}];
  const groups={widgets:[1],state:[]};
  const {paths}=triggerPaths(0,groups,hints,nodes,m,tours);
  assert.equal(paths.length,2);
  assert.deepEqual(Array.from(paths,p=>p[0].context.column),[1,31]);
  assert.deepEqual(Array.from(paths,p=>p[3].id),[5,6]);
  assert.equal(paths[0][1].conditional,true);
  assert.equal(paths[0].at(-1).tours.length,1);
  assert.equal(paths[1].at(-1).kind,'stop');
});
test('unbound callbacks and empty lifecycle bodies stay explicit',()=>{
  const nodes=[{name:'Page'},{name:'initState',parent:0},{kind:'field',parent:0}];
  const hints=[{kind:'handler',owner:1,lifecycle:true,events:[{kind:'empty'}]},
    {kind:'site',owner:1,bindings:[{trigger:true,name:'onTap',events:[{kind:'call',target:2}]}]}];
  const {paths}=triggerPaths(0,{widgets:[],state:[]},hints,nodes,{members:()=>[1],outgoing:new Map()},[]);
  assert.deepEqual(Array.from(paths,p=>p.at(-1).kind),['empty','unknown']);
});
