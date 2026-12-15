import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const split=vm.runInNewContext(readFileSync(new URL('toolbar.js',import.meta.url),'utf8')+';splitActions');
test('one remaining action stays directly available instead of opening More',()=>{
  for(const limit of [2,3,4,5]){
    for(let n=0;n<=10;n++){
      const actions=Array.from({length:n},(_,i)=>({id:i}));
      const [direct,menu]=split(actions,limit);
      assert.notEqual(menu.length,1);
      assert.equal(direct.length,n<=limit+1?n:limit);
      assert.deepEqual([...direct,...menu],actions);
    }
  }
});
