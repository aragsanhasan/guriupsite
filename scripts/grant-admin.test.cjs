const {test} = require('node:test');
const assert = require('node:assert/strict');
const {grant} = require('./grant-admin.cjs');

function fixture(customClaims = {}, disabled = false) {
  const messages = [];
  const user = {uid:'demo', customClaims, disabled};
  const service = {getUser:async()=>user, setCustomUserClaims:async()=>assert.fail('Unexpected write')};
  return {messages, run:(...flags)=>grant(['demo',...flags], project=>{
    assert.equal(project,'guriapp123');
    return service;
  },(...args)=>messages.push(args))};
}
test('standard preview keeps the existing admin option',async()=>{
  const f=fixture(); await f.run();
  assert.deepEqual(f.messages[0][1].changes,{admin:true});
});
test('standard admins can preview sadmin without writing or printing unrelated claims',async()=>{
  const f=fixture({admin:true,role:'user',privateInfo:'hidden'});
  await f.run('--sadmin');
  assert.deepEqual(f.messages[0][1],{projectId:'guriapp123',uid:'demo',previous:'user',changes:{role:'sadmin'}});
});
test('refuse missing or wrong confirmation, duplicates, unknown flags and disabled accounts',async()=>{
  const f=fixture();
  for(const flags of [['--sadmin','--apply'],['--sadmin','--apply','--confirm-uid=wrong'],['--sadmin','--sadmin'],['--unknown']])
    await assert.rejects(f.run(...flags),/Usage|confirm-uid/);
  await assert.rejects(fixture({},true).run('--sadmin'),/unavailable/);
});
test('existing superadmin is unchanged',async()=>{
  const f=fixture({role:'sadmin'}); await f.run('--sadmin');
  assert.equal(f.messages[0][0],'Already granted');
});
