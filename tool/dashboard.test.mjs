import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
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
test('switching tabs retains search and exact identity even on empty results',()=>{
  function element(){
    return {children:[],append(...items){this.children.push(...items)},
      replaceChildren(...items){this.children=items},setAttribute(){},click(){this.onclick()}};
  }
  const elements=new Map([['#data',{textContent:JSON.stringify(data)}]]);
  const document={createElement:element,querySelectorAll:()=>Array.from({length:4},element),
    querySelector(key){
      if (!elements.has(key)) elements.set(key,element());
      return elements.get(key);
    }};
  const context=vm.createContext({document,window:{scrollTo(){}}});
  const run=code=>vm.runInContext(code,context);
  run(readFileSync(new URL('app.js',import.meta.url),'utf8'));
  for (const [query,id,counts] of [['Other.save',4,[1,0,0,0]],['Store',1,[1,1,1,1]],['/items',3,[0,1,1,1]]]){
    run("search("+JSON.stringify(query)+");select("+id+")");
    counts.forEach((count,i)=>{
      run('tabs['+i+'].click()');
      assert.equal(run('selected'),id);
      assert.equal(run("$('input').value"),query);
      assert.equal(run("$('main').children.length"),count);
    });
  }
  run("tabs[1].click();search('save');select(3)");
  assert.equal(run("$('#matches').children.length"),0);
  run("search('sav')");
  assert.deepEqual(Array.from(run("$('#matches').children"),b=>b.textContent),['Other.save()']);
  run("select(null)");
  assert.equal(run("$('#matches').children.length"),2);
});
