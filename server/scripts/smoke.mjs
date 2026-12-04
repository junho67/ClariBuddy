import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import WebSocket from 'ws';

const base=(process.argv[2]??process.env.PUBLIC_URL??'').replace(/\/$/,'');
if(!/^https:\/\//.test(base))throw Error('Usage: npm run smoke -- https://your-api-address');
const request=(path,options={})=>fetch(base+path,{...options,signal:AbortSignal.timeout(path.endsWith('.task')?120000:20000)});
const health=await request('/health');assert.equal(health.status,200);
assert.equal((await health.json()).ready,true);
console.log('PASS: HTTPS trust and database health');
const config=await(await request('/api/config')).json();
assert.equal(config.mode,'live');assert.equal(config.roomEnabled,true);
for(const path of ['/','/privacy','/terms','/support','/delete-account','/delete-account/ko']){
  const response=await request(path);assert.equal(response.status,200);
  assert.ok((await response.text()).includes('ClariBuddy'));
}
console.log('PASS: public privacy, terms and support pages');
const model=await request('/vision/hand_landmarker.task');assert.equal(model.status,200);
assert.ok(model.headers.get('content-type')?.includes('application/octet-stream'));
if(process.env.SMOKE_FULL_MODEL==='1'){
  assert.equal(createHash('sha256').update(Buffer.from(await model.arrayBuffer())).digest('hex'),'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1');
}else{
  const reader=model.body.getReader();const first=await reader.read();assert.ok(first.value?.length>0);await reader.cancel();
}
const runtime=await request('/vision/vision_bundle.mjs');assert.equal(runtime.status,200);await runtime.body.cancel();
const wasm=await request('/vision/wasm/vision_wasm_internal.wasm');assert.equal(wasm.status,200);await wasm.body.cancel();
console.log(`PASS: hand model delivery, JavaScript runtime and WASM${process.env.SMOKE_FULL_MODEL==='1'?' (full model checksum verified)':''}`);
const unauthenticated=await request('/api/progress');assert.equal(unauthenticated.status,401);
console.log('PASS: private progress rejects unauthenticated access');
if(!config.accountsEnabled){
  const result=await request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  assert.equal(result.status,503);console.log('PASS: accounts explicitly disabled by operator configuration');
}
let session;let socket;
try{
  const guest=await request('/api/auth/guest',{method:'POST'});assert.equal(guest.status,201);
  session=await guest.json();
  assert.ok(typeof session.token==='string'&&session.kind==='guest','Guest session was not issued');
  const options={headers:{Authorization:`Bearer ${session.token}`}};
  const me=await request('/api/auth/me',options);assert.equal(me.status,200);
  socket=new WebSocket(base.replace(/^http/,'ws')+'/api/room');
  const identity=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Room handshake timeout')),15000);
    socket.on('error',()=>{clearTimeout(timer);reject(Error('Room connection failed'));});
    socket.on('message',raw=>{
      const message=JSON.parse(String(raw));
      if(message.type==='identity'){clearTimeout(timer);resolve(message);}
    });
  });
  await once(socket,'open');socket.send(JSON.stringify({type:'auth',token:session.token}));
  assert.ok((await identity).id===session.profileId,'Room identity did not match authenticated guest');
  console.log('PASS: guest authentication and WSS room identity');
  const ended=once(socket,'close');
  const logout=await request('/api/auth/logout',{...options,method:'POST'});assert.equal(logout.status,200);
  await Promise.race([ended,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('Room logout timeout')),5000);timer.unref();})]);
  const revoked=await request('/api/auth/me',options);assert.equal(revoked.status,401);
  console.log('PASS: logout revokes the session and disconnects the room');
}finally{
  socket?.terminate();
  // Use only sessions created by this test. Never print or persist their tokens.
  if(session?.token)await request('/api/auth/logout',{method:'POST',headers:{Authorization:`Bearer ${session.token}`}}).catch(()=>{});
}
console.log(`Smoke checks complete. Accounts: ${config.accountsEnabled?'enabled':'disabled'}, score reader: ${config.readerEnabled?'enabled':'disabled'}.`);
