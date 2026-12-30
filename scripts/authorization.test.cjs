// Offline handler tests. Only local route code runs, with in-memory service doubles.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../src/app/api');
let db, files, sent;
beforeEach(() => {
  db = {
    users: ['alice','bob','manager','fake'].map((_id,i) => ({
      _id, role: ['reagent','reagent','hoadmin','sadmin'][i], plan:'free'
    })),
    agents: [{_id:'alice'},{_id:'bob'}],
    hotels: [{_id:'h',hotelAdminId:'manager'},{_id:'other',ownerId:'bob'}],
    property: [{_id:'p',agentId:'alice'}], tenants:[{_id:'t',agentId:'alice'}],
    tour_requests:[{_id:'r',agentId:'alice',status:'pending'}],
    rooms:[{_id:'room',hotelId:'h',price:30}],
    bookings:[{_id:'b',userId:'alice',hotelId:'h',status:'pending'}]
  };
  files = new Map();
  sent = [];
});
function from(table) {
  const rows = db[table] ??= [];
  const filters = [];
  let action, value;
  function run(one) {
    let data = rows.filter(row => filters.every(f => f(row)));
    if (action === 'insert') { data = value; rows.push(...data); }
    if (action === 'update') data.forEach(row => Object.assign(row,value));
    if (action === 'delete') db[table] = rows.filter(row => !data.includes(row));
    return { data:one ? data[0] ?? null : data, error:null, count:data.length };
  }
  return {
    eq(k,v) { filters.push(row => row[k] === v); return this; },
    in(k,v) { filters.push(row => v.includes(row[k])); return this; },
    or(expr) {
      const conditions = expr.split(',').map(c => c.split('.eq.'));
      filters.push(row => conditions.some(([k,v]) => row[k] === v)); return this;
    },
    select(){return this}, limit(){return this}, order(){return this},
    update(v){action='update'; value=v; return this},
    delete(){action='delete'; return this},
    insert(v){action='insert'; value=Array.isArray(v)?v:[v]; return this},
    single(){return run(true)}, maybeSingle(){return run(true)},
    then(resolve){resolve(run(false))}
  };
}
const bucket = {name:'local', file:key => ({
  save:async (_,opts) => files.set(key,{...opts.metadata,generation:'7'}),
  makePublic:async () => {}, publicUrl:()=> 'https://storage.googleapis.com/local/'+key,
  getMetadata:async () => [files.get(key)],
  delete:async opts => {assert.equal(opts.ifGenerationMatch,'7'); files.delete(key)}
})};
const storage = {bucket:()=>bucket};
const services = {
  'next/server':{NextResponse:Response},
  'firebase-admin':{storage:()=>storage},
  '@/app/lib/supabase':{supabaseAdmin:{from}},
  '@/app/lib/firebase-admin':{
    adminStorage:storage, adminMessaging:{send:async msg=>sent.push(msg)},
    adminAuth:{
      async verifyIdToken(uid,revoked){
        assert.equal(revoked,true);
        if(uid==='invalid') throw Error('revoked');
        return {uid,admin:uid==='fake'};
      },
      async getUser(uid){
        return {disabled:uid==='disabled',customClaims:{
          admin:uid==='admin'||uid==='disabled',role:uid==='super'?'sadmin':undefined
        }};
      }
    }
  }
};
const cache = new Map();
function load(file) {
  if(cache.has(file)) return cache.get(file);
  const code = ts.transpileModule(fs.readFileSync(file,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  const exports = {};
  new Function('exports','require',code)(exports, name => {
    if(services[name]) return services[name];
    if(['node:crypto','date-fns'].includes(name)) return require(name);
    if(name.startsWith('@/app/api/')) return load(path.join(root,name.slice(10)+'.ts'));
    if(name.startsWith('.')) return load(path.resolve(path.dirname(file),name+'.ts'));
    throw Error('Unexpected dependency '+name);
  });
  cache.set(file,exports);
  return exports;
}
async function check(route,method,uid,status,body) {
  const file = path.join(root,route.split('?')[0],'route');
  const api = load(file+(fs.existsSync(file+'.ts')?'.ts':'.js'));
  const req = new Request('https://local.invalid/api/'+route,{
    method,headers:uid?{authorization:'Bearer '+uid}:{},
    body:body instanceof FormData ? body : JSON.stringify(body)
  });
  const result = await api[method](req);
  assert.equal(result.status,status,method+' '+route+' as '+uid+' returned '+result.status);
  return result;
}
test('01 setup binds the token UID and preserves role and plan',async()=>{
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET='local';
  const f=new FormData();
  f.set('uid','bob'); f.set('plan','premium'); f.set('image',new File(['x'],'a.jpg'));
  await check('setup','POST','invalid',401,f);
  for(const role of ['admin','sadmin','hoadmin']){
    f.set('role',role); await check('setup','POST','alice',403,f);
  }
  f.delete('role'); await check('setup','POST','fake',403,f);
  assert.equal(files.size,0);
  await check('setup','POST','alice',200,f);
  assert.equal(db.users[0].onboardingCompleted,true);
  assert.equal(db.users[0].role,'reagent'); assert.equal(db.users[0].plan,'free');
  assert.equal(db.users[1].onboardingCompleted,undefined);
});
test('02 current Firebase claims gate global administration and reporting',async()=>{
  for(const method of ['GET','PATCH','DELETE']) await check('admin',method,'fake',403);
  await check('admin','GET','admin',403);
  await check('admin?resource=users','GET','super',200);
  for(const route of ['overview','ads','campaigns'])
    await check('admin/manage/'+route,'GET','fake',403);
  await check('admin/manage/ads','POST','fake',403);
});
test('02 notifications reject stale or disabled admins before sending',async()=>{
  for(const route of ['admin/notify','tours/notify']){
    const body={title:'Test',messageBody:'Hello'};
    await check(route,'POST','fake',403,body);
    await check(route,'POST','disabled',401,body);
    await check(route,'POST','admin',200,body);
  }
  assert.equal(sent.length,2); assert.equal(db.notifications.length,2);
});
test('02 stored admin role grants no mixed-route override',async()=>{
  for(const route of ['hotels','properties','menu','restaurants','rooms','physical-rooms'])
    await check(route,'POST','fake',403,{});
  await check('analytics?agentId=alice','GET','fake',403);
  await check('users','PATCH','fake',403,{uid:'alice',isBanned:true});
  await check('users','PATCH','admin',200,{uid:'alice',isBanned:true});
  assert.equal(db.users[0].isBanned,true);
});
test('03 both SMS endpoints are disabled',async()=>{
  for(const route of ['sms','send-sms']) await check(route,'POST',null,410);
});
test('04 uploads bind owner and generation, legacy deletion requires admin',async()=>{
  const f=new FormData(); f.set('file',new File(['x'],'a.jpg'));
  await check('upload','POST','alice',200,f);
  const key=[...files.keys()][0];
  const body={fileUrl:'https://storage.googleapis.com/local/'+key};
  await check('upload','DELETE','bob',403,body);
  await check('upload','DELETE','alice',400,{fileUrl:'https://other.invalid/'+key});
  assert.equal(files.size,1);
  await check('upload','DELETE','alice',200,body);
  assert.equal(files.size,0);
  files.set(key,{generation:'7'});
  await check('upload','DELETE','alice',403,body);
  await check('upload','DELETE','admin',200,body);
});
test('05 agent edits are scoped and protected fields are excluded',async()=>{
  const body={id:'alice',name:'Test',plan:'pro',agentVerified:true};
  await check('agents','PATCH','bob',403,body);
  await check('agents','PATCH','alice',200,body);
  const {updatedAt,...profile}=db.agents[0];
  assert.deepEqual(profile,{_id:'alice',name:'Test'});
});
test('05 tenant access and assignments require the same agent',async()=>{
  await check('tenants?agentId=alice','GET','bob',403);
  await check('tenants','POST','bob',403,{propertyId:'p'});
  await check('tenants','PATCH','bob',403,{id:'t',name:'x'});
  await check('tenants','PATCH','alice',403,{id:'t',agentId:'bob'});
  await check('tenants?id=t','DELETE','bob',403);
  await check('tenants?id=t','DELETE','alice',200);
  assert.equal(db.tenants.length,0);
});
test('05 both tour handlers bind the property agent and requester',async()=>{
  await check('tours?agentId=alice','GET','bob',403);
  for(const route of ['tours','tour_requests']){
    const body={propertyId:'p',userId:'fake',agentId:'bob',date:'2030-01-01',time:'12:00'};
    await check(route,'POST','bob',201,body);
    assert.equal(db.tour_requests.at(-1).userId,'bob');
    assert.equal(db.tour_requests.at(-1).agentId,'alice');
    await check(route,'PATCH','bob',403,{id:'r',status:'cancelled'});
    await check(route,'PATCH','alice',200,{id:'r',status:'accepted'});
    assert.equal(db.tour_requests[0].status,'accepted');
  }
});
test('05 reviews bind author and restrict delete targets',async()=>{
  await check('reviews?id=x&type=users','DELETE','admin',400);
  for(const type of ['reviews','hotel_reviews']){
    await check('reviews','POST','alice',201,{targetId:'p',targetType:type==='reviews'?'agent':'hotel',rating:5,userId:'bob'});
    const row=db[type][0]; assert.equal(row.userId,'alice');
    const url='reviews?type='+type+'&id='+row._id;
    await check(url,'DELETE','bob',403);
    await check(url,'DELETE','alice',200);
    assert.equal(db[type].length,0);
  }
});
test('05 bookings restrict manual creation, reads, cancellation and deletion',async()=>{
  const b={id:'b',hotelId:'h',status:'cancelled'};
  await check('bookings?id=b','GET','bob',403);
  await check('bookings','POST','bob',403,{hotelId:'h',source:'admin_manual'});
  await check('bookings','PATCH','bob',403,b);
  await check('bookings','PATCH','alice',403,{...b,totalAmount:0});
  await check('bookings','PATCH','alice',200,b);
  assert.equal(db.bookings[0].status,'cancelled');
  await check('bookings?id=b&hotelId=h','DELETE','alice',403);
  await check('bookings?id=b&hotelId=h','DELETE','manager',200);
  assert.equal(db.bookings.length,0);
});
test('05 guest bookings cannot claim a customer or another hotel room',async()=>{
  const body={userId:'alice',roomId:'room',status:'confirmed',checkIn:'2030-01-01',checkOut:'2030-01-02'};
  await check('bookings','POST',null,400,{...body,hotelId:'other'});
  await check('bookings','POST',null,201,{...body,hotelId:'h'});
  assert.equal(db.bookings.at(-1).userId,'guest');
  assert.equal(db.bookings.at(-1).status,'pending');
});
