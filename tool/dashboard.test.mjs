import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {page} from './atlas.mjs';
import {dashboard} from './dashboard.mjs';

const file='lib/example.dart';
const nodes=[
  {id:file,name:'example.dart',kind:'file'},
  {id:'a',name:'Store',kind:'class',parent:file},
  {id:'b',name:'Other',kind:'class',parent:file},
  {id:'one',name:'save',kind:'method',parent:'a'},
  {id:'two',name:'save',kind:'method',parent:'b'},
  {id:'route',name:'StoreRoute',kind:'class',parent:file},
  {id:'args',name:'StoreRouteArgs',kind:'class',parent:file},
  {id:'page',name:'StorePage',kind:'class',parent:file},
  {id:'field',name:'builder',kind:'field',parent:'route'}
].map((n,i)=>({...n,file,line:i+1}));
const route={kind:'route',type:'route',value:'/store'};
const graph={nodes,edges:[{from:'two',to:'one',kind:'calls',line:5}],
  flutterHints:[route,...['args','page'].map(type=>({kind:'creation',owner:'field',type}))]};
const data=dashboard(graph,[{entry:'one',ui:[route],bindings:[],constructors:[],tests:[],service:[]}],
  [{title:'Store.save()',summary:'POST /items',search:file,filename:'map-0.html'}]);

test('route resolves the page and only the traced method',()=>{
  assert.equal(data.screens[0].page,7);
  for(const item of [data.flows[0],data.screens[0]]){
    assert.ok(item.refs.includes(1) && item.refs.includes(3));
    assert.ok(!item.refs.includes(4));
  }
});
test('fallback preserves import map without inventing flows',()=>{
  const d=dashboard({...graph,flutterHints:[]},[],[{filename:'map-0.html'}]);
  assert.ok(d.estimated);
  assert.equal(d.flows.length,0);
  assert.equal(d.fallback,'map-0.html');
});
const source=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const model=vm.runInNewContext(source('model.js')+';atlasModel');
test('non-Cubit flows, same names, symbol search and callback evidence',()=>{
  const m=model({...data,edges:[...data.edges,[4,3,'references',8]]});
  assert.equal(m.search('Other.save()')[0],4);
  assert.equal(m.search('/items')[0],3);
  assert.equal(m.neighbors(4)[0].id,3);
  assert.equal(m.neighbors(4)[0].evidence.length,2);
  assert.equal(m.pages(3)[0].id,7);
  assert.equal(m.pages(4).length,0);
  assert.equal(m.impact(1).size,2);
});
test('shortest impact tree keeps repeated sites, breaks cycles and respects file boundaries',()=>{
  const m=model({...data,edges:[[4,3,'calls',1],[4,3,'calls',2],[7,4,'calls',3],
    [8,7,'calls',4],[3,8,'calls',5],[8,4,'calls',6]]});
  const tree=m.impact(3);
  assert.deepEqual([...tree.keys()],[3,4,7,8]);
  assert.equal(tree.get(3)[0].evidence.length,2);
  assert.equal(tree.get(4).length,2);
  assert.equal(tree.get(7).length,0);
  assert.equal(m.impact(0).size,1);
});
test('route evidence follows state and mixin, never a similarly named sibling',()=>{
  const more=[['create','createState','method','page'],['state','StoreState','class',file],
    ['helper','Helper','mixin',file],['listen','listen','method','helper'],
    ['second','DetailScreen','class',file],['build','build','method','state']];
  const g={...graph,nodes:[...nodes,...more.map(([id,name,kind,parent])=>({id,name,kind,parent,file,line:2}))],
    flutterHints:[...graph.flutterHints,route],
    edges:[['create','state','creates'],['state','helper','with'],['listen','one','calls'],['build','second','creates']]
      .map(([from,to,kind])=>({from,to,kind,line:1}))};
  const d=dashboard(g,[],[]);
  assert.equal(d.routeCount,2);
  assert.equal(d.screens.length,1);
  assert.equal(model(d).pages(3)[0].evidence.length,3);
  assert.equal(model(d).pages(4).length,0);
  const fallback=model(dashboard({...g,flutterHints:[]},[],[]));
  assert.equal(fallback.pages(7)[0].id,13);
});
test('defaults stay scoped to a caller and never become impact edges',()=>{
  const b={caller:1,abstract:2,target:3};
  const m=model({...data,flows:[{...data.flows[0],defaults:[b]}]});
  assert.equal(m.inferred(1,2).target,3);
  assert.equal(m.inferred(4,2),null);
  assert.equal(m.impact(3).size,2);
  const ambiguous=model({...data,flows:[{...data.flows[0],defaults:[b,{...b,target:4}]}]});
  assert.equal(ambiguous.inferred(1,2),null);
});
test('local HTML escapes project content and needs no embedded viewer',()=>{
  const project='</script><script>throw 1</script>$&';
  const html=page({...data,project});
  assert.ok(!html.includes('<iframe')&&!html.includes(project));
  assert.equal(JSON.parse(html.split('id="data">')[1].split('</script>')[0]).project,project);
  assert.throws(()=>dashboard({...graph,edges:[{from:'no',to:'a'}]},[],[]),/identity/);
});
test('switching tabs retains search and exact identity even on empty results',()=>{
  function element(){
    return {children:[],style:{},dataset:{},scrollTo(){},querySelector(){return null},
      append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items},
      setAttribute(){},click(){this.onclick()}};
  }
  const elements=new Map([['#data',{textContent:JSON.stringify(data)}]]);
  const document={createElement:element,querySelectorAll:()=>Array.from({length:4},element),
    addEventListener(){},querySelector(key){
      if(!elements.has(key))elements.set(key,element());
      return elements.get(key);
    }};
  const context=vm.createContext({document,window:{scrollTo(){},matchMedia:()=>({matches:false})}});
  const run=code=>vm.runInContext(code,context);
  run(['language','model','paths', 'screens','bookmarks','flowmap','player','explore','values','toolbar','app'].map(n=>source(n+'.js')).join('\n'));
  for(const [query,id,counts] of [['Other.save',4,[1,0,1,0]],['Store',1,[1,1,0,1]],['/items',3,[0,1,0,1]]]){
    run("input.value="+JSON.stringify(query)+";suggestions();results.children[0].click()");
    counts.forEach((count,i)=>{
      run('tabs['+i+'].click()');
      assert.equal(run('selected'),id);
      assert.equal(run('input.value'),query);
      assert.equal(run('relations(selected).length'),count);
    });
  }
  run("input.value='sav';suggestions()");
  assert.deepEqual(Array.from(run('results.children'),b=>b.textContent),['Other.save()']);
  run("select(null);suggestions()");
  assert.equal(run('results.children.length'),2);
});
test('module dependencies group external imports and retain each source location',()=>{
  const paths=['lib/ui/a.dart','lib/ui/b.dart','lib/model/a.dart','lib/model/b.dart'];
  const graph={nodes:paths.map((path,i)=>({path,file:i,kind:'file',name:path.split('/').pop()})),
    edges:[[0,1,'imports',1],[0,2,'imports',2],[1,3,'imports',3]],screens:[],flows:[]};
  const m=model(graph);
  const deps=m.dependencies('lib/ui');
  assert.equal(deps.length,1);
  assert.equal(deps[0].id,'lib/model');
  assert.equal(deps[0].evidence.length,2);
  assert.equal(m.dependencies(0).length,2);
  assert.equal(m.dependencies('lib').length,0);
});

test('walkthrough pairs each UI call site with its own origin and keeps defaults inferred',()=>{
  const trace={entry:'one',ui:[],constructors:[],tests:[],verb:'POST',path:'/store',
    origins:[
      {call:{from:'field',line:12},path:[route,{type:'page'}]},
      {call:{from:'two',line:23},path:[]}
    ],
    bindings:[{call:{owner:'one',target:'two'},target:'two',
      default:{owner:'one',implementation:'b',param:'repository',line:30}}],
    endpoint:{owner:'two',target:'one',line:31},network:{owner:'one',line:48},
    service:[{},{},{owner:'two',implementation:'a',line:40}]};
  const {tour}=dashboard(graph,[trace],[]).flows[0];
  assert.equal(tour.origins[0].page,7);
  assert.equal(tour.origins[0].route,'/store');
  assert.equal(tour.origins[1].page,undefined);
  assert.equal(tour.origins[1].line,23);
  assert.equal(tour.steps[0].inferred,true);
  assert.equal(tour.steps[0].line,30);
  assert.equal(tour.api,'POST /store');
  const old=dashboard(graph,[{...trace,origins:undefined,ui:[{kind:'calls',from:'two',line:23}]}],[]);
  assert.equal(old.flows[0].tour.origins[0].caller,4);
  assert.equal(data.flows[0].tour,null);
});

test('playback pauses on manual navigation, respects reduced motion and restores the graph',()=>{
  const ids=new Map(),events=new Map(),pending=new Set();
  const el=()=>({children:[],style:{setProperty(){}},classList:{toggle(){},contains(){return false}},setAttribute(){},scrollTo(){},focus(){},
    get childNodes(){return this.children},
    getBoundingClientRect(){return {top:0,bottom:1}},
    append(...items){this.children.push(...items)},
    replaceChildren(...items){this.children=items},
    click(){if(!this.disabled)this.onclick()}});
  const $=id=>{if(!ids.has(id))ids.set(id,el());return ids.get(id)};
  const side=$('aside'),viewport=$('#viewport'),original=el();
  side.append(original);
  let reduced=false;
  const tour={origins:[{caller:2,line:24}],steps:[{owner:1,id:1,role:'API hedefi',line:32}],api:'POST /store'};
  const context=vm.createContext({flowMap:()=>({active:()=>false,toggle(){},mark(){}}),editor(){},changes(){},relatedTests(){},$,el,side,viewport,selected:3,nodes:data.nodes,flows:[{tour,entry:3}],view:2,
    name:String,loc:String,input:el(),expanded:new Set(),fit(){},select(){},
    window:{matchMedia:()=>({matches:reduced})},document:{addEventListener:(k,v)=>events.set(k,v)},
    setTimeout:fn=>{pending.add(fn);return fn},clearTimeout:fn=>pending.delete(fn),
    btn:(label,fn)=>Object.assign(el(),{onclick:fn,textContent:label})});
  const player=vm.runInContext(source('language.js')+'\n'+source('player.js')+';createPlayer()',context);
  player.update();
  $('#launch').click();
  assert.equal(pending.size,1);
  $('#panel').click();
  assert.equal(side.hidden,true);
  events.get('keydown')({key:'ArrowRight',preventDefault(){}});
  assert.equal($('#count').textContent,'2 / 3');
  assert.equal(pending.size,0);
  $('#next').click();
  assert.equal($('#next').disabled,true);
  $('#play').click();
  assert.equal($('#count').textContent,'1 / 3');
  $('#exit').click();
  assert.equal(side.children[0],original);
  assert.equal(pending.size,0);
  assert.equal(side.hidden,true);
  reduced=true;
  $('#launch').click();
  assert.equal(pending.size,0);
  $('#play').click();
  assert.equal(pending.size,1);
  context.view=3;
  player.update();
  assert.equal(pending.size,0);
  assert.equal($('#player').hidden,true);
});

test('English labels preserve source identifiers and singular counts',()=>{
  const context=vm.createContext({location:{hash:'#en'}});
  const run=code=>vm.runInContext(code,context);
  run(source('language.js')+';const fmt=String');
  assert.equal(run("quantity(1,'dal','branches')"),'1 branch');
  assert.equal(run("quantity(2,'dal','branches')"),'2 branches');
  assert.equal(run("roleLabel('Servis kaydı')"),'Service registration');
  assert.equal(run("roleLabel('BookCubit.load')"),'BookCubit.load');
});

test('indexed snapshots preserve node zero, route evidence and edges',()=>{
  const raw={nodes:[
    {id:'file',name:'shop.dart',kind:'file',file:'file',line:1},
    {id:'book',name:'BookPage',kind:'class',file:'file',line:2},
    {id:'open',name:'open',kind:'method',file:'file',parent:'book',line:3}
  ],edges:[{from:'open',to:'book',kind:'creates',line:4}],
    flutterHints:[{kind:'route',type:'book',value:'/book'}]};
  const packed={indexed:true,nodes:[
    ['shop.dart','file',1,null,0,'file',0],
    ['BookPage','class',2,null,0],
    ['open','method',3,1,0]
  ],edges:[[2,1,'creates',4]],flutterHints:[{kind:'route',type:1,value:'/book'}]};
  assert.deepEqual(dashboard(packed,[],[]),dashboard(raw,[],[]));
});

const {pathRecords,commonStart}=vm.runInNewContext(source('bookmarks.js')+';({pathRecords,commonStart})');
const finder=vm.runInNewContext(source('paths.js')+';pathFinder');
function bookmarks(d){
  const m=model(d), f=finder(m,d.nodes,[],[]);
  return pathRecords(d.nodes,m,f);
}
test('saved links survive reordered ids and line moves, but require the original evidence',()=>{
  const path=[{id:4},{id:3,type:'calls',evidence:[[4,3,'calls',5]]}];
  const saved=bookmarks(data).capture(path);
  const reordered=dashboard({...graph,nodes:[...nodes].reverse(),edges:[{...graph.edges[0],line:75}]},[],[]);
  const check=bookmarks(reordered).resolve(saved);
  assert.equal(check.status,'ok');
  assert.equal(check.path.at(-1).evidence[0][3],75);
  assert.equal(bookmarks({...data,edges:[]}).resolve(saved).status,'changed');
  assert.equal(bookmarks({...data,edges:[[4,3,'references',5]]}).resolve(saved).status,'changed');
  const update=patch=>bookmarks({...data,nodes:data.nodes.map((n,i)=>i===3?{...n,...patch}:n)}).resolve(saved);
  assert.equal(update({name:'renamed'}).status,'missing');
  assert.equal(update({signature:['void',['arg','int']]}).status,'missing');
  assert.equal(bookmarks({...data,nodes:[...data.nodes,data.nodes[3]]}).resolve(saved).status,'changed');
  assert.equal(commonStart(saved,[saved[0],{...saved[1],type:'references'}]),1);
});

const navigationModel=vm.runInNewContext(source('screens.js')+';navigationModel');
test('screen walks preserve a repeated screen and invalidate the first broken transition',()=>{
  const screens=[{page:1,proofs:[{link:true,id:2,chain:[[3,2,'creates',7]]}]},
    {page:2,proofs:[{link:true,id:1,chain:[[4,1,'creates',9]]}]}];
  const m=model(data),nav=navigationModel(screens,data.nodes,m,[]);
  const records=pathRecords(data.nodes,m,null,nav);
  const saved=records.capture([{id:1},nav.exits(1)[0],nav.exits(2)[0]]);
  screens[0].proofs[0].chain[0][3]=200;
  assert.equal(records.resolve(saved,true).status,'ok');
  screens[1].proofs=[];
  const broken=records.resolve(saved,true);
  assert.equal(broken.status,'changed');
  assert.equal(broken.path.length,2);
});
test('screen proof distinguishes alternative handlers and rejects ambiguity',()=>{
  const screens=[{page:1,proofs:[3,4].map(from=>({id:2,link:true,chain:[[from,2,'creates',9]]}))},{page:2,proofs:[]}];
  const m=model(data),nav=navigationModel(screens,data.nodes,m,[]);
  const records=pathRecords(data.nodes,m,null,nav);
  const saved=records.capture([{id:1},nav.exits(1)[1]]);
  assert.equal(records.resolve(saved,true).path[1].evidence[0][0],4);
  screens[0].proofs.push(screens[0].proofs[1]);
  assert.equal(records.resolve(saved,true).status,'changed');
  screens[0].proofs.splice(1);
  assert.equal(records.resolve(saved,true).status,'changed');
});
test('screen contents follow components, stop at another page and scope service origins',()=>{
  const nodes=data.nodes.map((n,i)=>i===2?{...n,uiKind:'widget'}:n);
  const edges=[[3,2,'creates',1],[4,1,'creates',2],[4,7,'creates',3]];
  const screens=[{page:1,title:'first',proofs:[]},{page:7,title:'second',proofs:[]}];
  const flows=[{entry:3,tour:{origins:[{page:1,caller:3},{page:7,caller:4}],steps:[]}}];
  const m=model({nodes,edges,screens,flows:[]}),nav=navigationModel(screens,nodes,m,flows);
  const groups=nav.anatomy(1);
  assert.deepEqual([...groups.widgets],[2]);
  assert.deepEqual([...groups.methods],[3,4]);
  assert.equal(nav.tours(1).length,1);
  assert.equal(nav.tours(1)[0].o.caller,3);
});

const flowGeometry=vm.runInNewContext(source('flowmap.js')+';flowGeometry');
test('flow map links successive visits across row turns without overlapping cards',()=>{
  const heights=[90,145,90,100,130,90,90];
  for(const cols of [1,2,3,4,7]){
    const {positions,links}=flowGeometry(heights,215,cols);
    assert.equal(positions.length,heights.length);
    assert.equal(links.length,heights.length-1);
    for(const [i,path] of links.entries()){
      assert.doesNotMatch(path,/NaN|undefined/);
      const a=positions[i],b=positions[i+1];
      if((i+1)%cols===0){
        assert.equal(a.x,b.x);
        assert.ok(a.y+a.h<b.y);
        assert.match(path,/ V/);
      }else{
        assert.ok(Math.abs(a.x-b.x)>a.w);
        assert.match(path,/ Q/);
      }
    }
  }
});
test('map preserves single-step routes without a fabricated link',()=>{
  const geo=flowGeometry([112],240,1);
  assert.equal(geo.links.length,0);
  assert.equal(geo.positions[0].h,112);
});
