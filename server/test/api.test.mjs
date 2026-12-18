import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import WebSocket from 'ws';
import {createApplication} from '../src/app.mjs';
import {configuration} from '../src/config.mjs';
import {POLICY_VERSION} from '../src/legal.mjs';
import {contentFor} from '../src/reader.mjs';
import {digest} from '../src/auth.mjs';
import {openStore} from '../src/store.mjs';
import {runInNewContext} from 'node:vm';
import {request as httpRequest} from 'node:http';
async function fixture(t,changes={}){
 const directory=await mkdtemp(join(tmpdir(),'claribuddy-test-'));const reads=[];
 const app=await createApplication({...configuration({}),readerEnabled:true,...changes,dbPath:join(directory,'test.sqlite')},{reader:async pages=>{contentFor(pages);reads.push(pages);return{title:'Test',composer:null,tempo:90,timeSignature:'4/4',parts:[{name:'Clarinet',bbClarinet:true,measures:['C4w']}]};}});
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');const base=`http://127.0.0.1:${app.server.address().port}`;
 t.after(async()=>{await app.close();await rm(directory,{recursive:true,force:true});});
 const call=async(path,{method='GET',body,token,headers={}}={})=>{const res=await fetch(base+path,{method,headers:{...(body!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`} : {}),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});return{status:res.status,body:await res.json(),headers:res.headers};};
 const user=async(username='person')=>{const result=await call('/api/auth/signup',{method:'POST',body:{username,password:'test-password-123',termsVersion:POLICY_VERSION,backupConsentVersion:POLICY_VERSION}});assert.equal(result.status,201);return result.body;};
 return{...app,call,user,base,reads,directory};
}
test('SMTP-free signup requires explicit backup consent and stores only password/recovery/session hashes',async t=>{
 const f=await fixture(t);
 assert.equal((await f.call('/api/auth/signup',{method:'POST',body:{username:'person',password:'test-password-123',termsVersion:POLICY_VERSION}})).status,400);
 const a=await f.user();assert.equal(a.kind,'account');assert.equal(a.username,'person');assert.ok(a.recoveryCode.startsWith('CBR1-'));
 const stored=f.db.prepare('SELECT password,recovery_hash FROM users').get();assert.ok(!stored.password.includes('test-password'));assert.ok(stored.recovery_hash===digest(a.recoveryCode));assert.ok(f.db.prepare('SELECT hash FROM sessions').get().hash!==a.token);
 assert.equal(f.db.prepare('SELECT count(*) AS n FROM consents').get().n,1);
 assert.equal((await f.call('/api/auth/signup',{method:'POST',body:{username:'person',password:'test-password-123',termsVersion:POLICY_VERSION,backupConsentVersion:POLICY_VERSION}})).status,409);
 assert.equal((await f.call('/api/auth/login',{method:'POST',body:{username:'PERSON',password:'test-password-123'}})).status,200);
 assert.equal((await f.call('/api/auth/forgot-password',{method:'POST',body:{}})).status,410);
});
test('single-use recovery rotates keys and revokes every old session',async t=>{
 const f=await fixture(t);const a=await f.user();
 const recovered=await f.call('/api/auth/recover',{method:'POST',body:{username:'person',recoveryCode:a.recoveryCode,newPassword:'new-password-456'}});assert.equal(recovered.status,200);assert.ok(recovered.body.recoveryCode!==a.recoveryCode);
 assert.equal((await f.call('/api/auth/me',{token:a.token})).status,401);
 assert.equal((await f.call('/api/auth/recover',{method:'POST',body:{username:'person',recoveryCode:a.recoveryCode,newPassword:'third-password-789'}})).status,401);
 assert.equal((await f.call('/api/auth/login',{method:'POST',body:{username:'person',password:'test-password-123'}})).status,401);
 const b=await f.call('/api/auth/login',{method:'POST',body:{username:'person',password:'new-password-456'}});assert.equal(b.status,200);
 const rotated=await f.call('/api/account/recovery-key',{method:'POST',token:b.body.token,body:{password:'new-password-456'}});assert.equal(rotated.status,200);assert.ok(rotated.body.recoveryCode!==recovered.body.recoveryCode);
 assert.equal((await f.call('/api/auth/recover',{method:'POST',body:{username:'person',recoveryCode:recovered.body.recoveryCode,newPassword:'fourth-password-123'}})).status,401);
});
test('private progress is durable and rejects stale versions, non-accounts and withdrawn consent',async t=>{
 const f=await fixture(t);const a=await f.user();const b=await f.user('other');const guest=(await f.call('/api/auth/guest',{method:'POST'})).body;
 assert.equal((await f.call('/api/progress')).status,401);assert.equal((await f.call('/api/progress',{token:guest.token})).status,403);
 assert.equal((await f.call('/api/progress',{method:'PUT',token:a.token,body:{state:{xp:50,scores:[]},version:0}})).body.version,1);
 assert.equal((await f.call('/api/progress',{method:'PUT',token:a.token,body:{state:{xp:0},version:0}})).status,409);
 assert.equal((await f.call('/api/progress',{token:b.token})).body.state,null);
 const reopened=await createApplication({...configuration({}),dbPath:join(f.directory,'test.sqlite')});assert.equal(JSON.parse(reopened.db.prepare('SELECT state FROM progress WHERE user_id=?').get(a.profileId).state).xp,50);await reopened.close();
 assert.equal((await f.call('/api/account/backup-consent',{method:'PUT',token:a.token,body:{enabled:false}})).status,200);
 assert.equal((await f.call('/api/progress',{method:'PUT',token:a.token,body:{state:{xp:1},version:1}})).status,403);
 assert.equal((await f.call('/api/progress',{token:a.token})).body.state.xp,50);
 await f.call('/api/progress',{method:'DELETE',token:a.token});assert.equal((await f.call('/api/progress',{token:a.token})).body.state,null);
 assert.equal((await f.call('/api/account/backup-consent',{method:'PUT',token:a.token,body:{enabled:true}})).status,400);
 assert.equal((await f.call('/api/account/backup-consent',{method:'PUT',token:a.token,body:{enabled:true,version:POLICY_VERSION}})).status,200);
});
test('account export excludes credentials and deletion cascades personal records; restricted accounts retain deletion access',async t=>{
 const f=await fixture(t);const a=await f.user();const b=await f.user('other');
 await f.call('/api/progress',{method:'PUT',token:a.token,body:{state:{xp:100},version:0}});
 await f.call('/api/room/report',{method:'POST',token:a.token,body:{target:b.profileId,reason:'spam'}});
 const exported=await f.call('/api/account/export',{token:a.token});assert.equal(exported.status,200);const text=JSON.stringify(exported.body);for(const secret of [a.token,a.recoveryCode,'test-password-123'])assert.ok(!text.includes(secret));assert.ok(!text.includes('recovery_hash'));
 f.db.prepare('UPDATE users SET banned=1 WHERE id=?').run(a.profileId);
 assert.equal((await f.call('/api/read',{method:'POST',token:a.token,body:{}})).status,403);
 assert.equal((await f.call('/api/account/export',{token:a.token})).status,200);
 assert.equal((await f.call('/api/account',{method:'DELETE',token:a.token,body:{password:'wrong'}})).status,401);
 assert.equal((await f.call('/api/account',{method:'DELETE',token:a.token,body:{password:'test-password-123'}})).status,200);
 for(const table of ['progress','sessions','mail_tokens','consents'])assert.equal(f.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE user_id=?`).get(a.profileId).n,0);
 for(const table of ['support_tickets','reports','blocks'])assert.equal(f.db.prepare(`SELECT count(*) AS n FROM ${table} WHERE owner=?`).get(a.profileId).n,0);
 assert.equal((await f.call('/api/auth/me',{token:a.token})).status,401);assert.equal((await f.call('/api/auth/me',{token:b.token})).status,200);
});
test('in-app support is private, requires consent and is removable with guest identity',async t=>{
 const f=await fixture(t);const a=(await f.call('/api/auth/guest',{method:'POST'})).body;const b=(await f.call('/api/auth/guest',{method:'POST'})).body;
 assert.equal((await f.call('/api/support',{method:'POST',token:a.token,body:{category:'bug',message:'The metronome did not start'}})).status,400);
 const ticket=await f.call('/api/support',{method:'POST',token:a.token,body:{category:'bug',message:'The metronome did not start',privacyVersion:POLICY_VERSION}});assert.equal(ticket.status,201);
 assert.equal((await f.call('/api/support',{token:a.token})).body.tickets.length,1);assert.equal((await f.call('/api/support',{token:b.token})).body.tickets.length,0);
 f.db.prepare('UPDATE support_tickets SET response=?,status=?,updated_at=? WHERE id=?').run('Please check your permissions.','replied',Date.now(),ticket.body.id);
 assert.equal((await f.call('/api/support',{token:a.token})).body.tickets[0].status,'replied');
 assert.equal((await f.call('/api/identity',{method:'DELETE',token:a.token})).status,200);assert.equal(f.db.prepare('SELECT count(*) AS n FROM support_tickets WHERE owner=?').get(a.profileId).n,0);assert.equal((await f.call('/api/auth/me',{token:a.token})).status,401);
});
test('password change and sign-out-other-devices preserve the current session only',async t=>{
 const f=await fixture(t);const a=await f.user();const b=(await f.call('/api/auth/login',{method:'POST',body:{username:'person',password:'test-password-123'}})).body;
 assert.equal((await f.call('/api/account/password',{method:'POST',token:a.token,body:{password:'wrong',newPassword:'new-password-456'}})).status,401);
 assert.equal((await f.call('/api/account/password',{method:'POST',token:a.token,body:{password:'test-password-123',newPassword:'new-password-456'}})).status,200);
 assert.equal((await f.call('/api/auth/me',{token:b.token})).status,401);assert.equal((await f.call('/api/auth/me',{token:a.token})).status,200);
});
test('SQLite online backup includes committed WAL data and passes integrity checks',async t=>{
 const f=await fixture(t);const a=await f.user();await f.call('/api/progress',{method:'PUT',token:a.token,body:{state:{xp:123},version:0}});
 const dir=join(f.directory,'backups');await promisify(execFile)(process.execPath,[new URL('../scripts/backup.mjs',import.meta.url).pathname],{env:{...process.env,DB_PATH:join(f.directory,'test.sqlite'),BACKUP_DIR:dir}});
 const[file]=await readdir(dir);const restored=new DatabaseSync(join(dir,file),{readOnly:true});try{assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(JSON.parse(restored.prepare('SELECT state FROM progress WHERE user_id=?').get(a.profileId).state).xp,123);}finally{restored.close();}
});
test('additive schema migration preserves existing data and can be rerun',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'claribuddy-migration-'));t.after(()=>rm(dir,{recursive:true,force:true}));const path=join(dir,'legacy.sqlite');const old=new DatabaseSync(path);
 old.exec("CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL,verified INTEGER NOT NULL DEFAULT 0,banned INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);INSERT INTO users VALUES('old','legacy@fixture.test','non-credential-fixture',1,0,1);PRAGMA user_version=1;");old.close();
 let db=openStore(path);assert.equal(db.prepare('SELECT count(*) AS n FROM users WHERE id=?').get('old').n,1);assert.equal(db.prepare('PRAGMA user_version').get().user_version,2);db.close();db=openStore(path);assert.equal(db.prepare('SELECT count(*) AS n FROM users').get().n,1);db.close();
});
test('reader enforces authorization, per-upload consent, input validation and quota',async t=>{
 const f=await fixture(t,{readerDaily:4});const token=(await f.call('/api/auth/guest',{method:'POST'})).body.token;const pages=[{mediaType:'image/png',data:'aGVsbG8='}];
 assert.equal((await f.call('/api/read',{method:'POST',body:{pages}})).status,401);
 assert.equal((await f.call('/api/read',{method:'POST',token,body:{pages}})).status,400);assert.equal(f.reads.length,0);
 assert.equal((await f.call('/api/read',{method:'POST',token,body:{pages,aiConsentVersion:POLICY_VERSION}})).status,200);
 assert.equal((await f.call('/api/read',{method:'POST',token,body:{pages:[],aiConsentVersion:POLICY_VERSION}})).status,400);
 assert.equal((await f.call('/api/read',{method:'POST',token,body:{pages,aiConsentVersion:POLICY_VERSION}})).status,200);
 assert.equal((await f.call('/api/read',{method:'POST',token,body:{pages,aiConsentVersion:POLICY_VERSION},headers:{'X-Forwarded-For':'spoof'}})).status,429);
});
test('reader rejects unsupported type, malformed base64, mixed PDF/images and excessive size',()=>{
 for(const pages of [[],Array.from({length:11},()=>({mediaType:'image/png',data:'YWJj'})),[{mediaType:'image/heic',data:'YWJj'}],[{mediaType:'application/pdf',data:'YWJj'},{mediaType:'image/png',data:'YWJj'}],[{mediaType:'image/png',data:'a'.repeat(5*1024*1024+4)}],[{mediaType:'image/png',data:'wrong'}]])assert.throws(()=>contentFor(pages));
});
function watch(ws){const seen=[];const waiting=[];ws.on('message',raw=>{const m=JSON.parse(String(raw));seen.push(m);for(const w of [...waiting])if(w.p(m)){clearTimeout(w.timer);waiting.splice(waiting.indexOf(w),1);w.resolve(m);}});return p=>{const old=seen.find(p);if(old)return Promise.resolve(old);return new Promise((resolve,reject)=>{const w={p,resolve,timer:setTimeout(()=>reject(Error('Room timeout')),3000)};waiting.push(w);});};}
test('room authenticates server identities, suppresses arbitrary text and enforces reports, blocks and logout',async t=>{
 const f=await fixture(t);const a=(await f.call('/api/auth/guest',{method:'POST'})).body;const b=(await f.call('/api/auth/guest',{method:'POST'})).body;
 const wa=new WebSocket(f.base.replace('http','ws')+'/api/room');const wb=new WebSocket(f.base.replace('http','ws')+'/api/room');const waitA=watch(wa);const waitB=watch(wb);t.after(()=>{wa.terminate();wb.terminate();});await Promise.all([once(wa,'open'),once(wb,'open')]);
 wa.send(JSON.stringify({type:'auth',token:a.token}));wb.send(JSON.stringify({type:'auth',token:b.token}));assert.ok((await waitA(m=>m.type==='identity')).id===a.profileId);await waitB(m=>m.type==='identity');
 wa.send(JSON.stringify({type:'hello',id:b.profileId,name:'unsafe arbitrary name',fur:'golden',items:[]}));const room=await waitB(m=>m.type==='room'&&m.players.some(p=>p.id===a.profileId&&p.fur==='golden'));assert.notEqual(room.players.find(p=>p.id===a.profileId).name,'unsafe arbitrary name');
 wa.send(JSON.stringify({type:'status',state:'practicing',piece:'private score title'}));const playing=await waitB(m=>m.type==='room'&&m.players.some(p=>p.id===a.profileId&&p.state==='practicing'));assert.equal(playing.players.find(p=>p.id===a.profileId).piece,'Practicing');
 assert.equal((await f.call('/api/room/report',{method:'POST',token:b.token,body:{target:a.profileId,reason:'spam'}})).status,201);assert.equal((await f.call('/api/support',{token:b.token})).body.tickets.length,1);
 assert.equal((await f.call('/api/room/blocks',{token:b.token})).body.targets.length,1);await f.call('/api/room/block',{method:'POST',token:b.token,body:{target:a.profileId,remove:true}});assert.equal((await f.call('/api/room/blocks',{token:b.token})).body.targets.length,0);
 const ended=once(wa,'close');await f.call('/api/auth/logout',{method:'POST',token:a.token});await ended;
});
test('CORS, malformed input and protected runtime paths fail closed; bilingual policy is public',async t=>{
 const f=await fixture(t);assert.equal((await f.call('/health',{headers:{Origin:'https://untrusted.test'}})).status,403);
 assert.equal((await fetch(f.base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'})).status,400);
 assert.equal((await fetch(f.base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'a'.repeat(9000)})).status,413);
 assert.equal((await fetch(f.base+'/vision/not-a-file')).status,404);const runtime=await fetch(f.base+'/vision/vision_bundle.mjs');assert.equal(runtime.status,200);assert.ok((await runtime.text()).includes('HandLandmarker'));
 assert.equal((await fetch(f.base+'/privacy/ko')).status,200);assert.equal((await f.call('/api/legal/privacy')).body.version,POLICY_VERSION);
});
test('HTTP setup mode refuses personal data; live accounts need no SMTP and user API keys require a workspace',async t=>{
 const f=await fixture(t,configuration({NODE_ENV:'production',SERVICE_MODE:'setup'}));assert.equal((await f.call('/health')).body.ready,false);assert.equal((await f.call('/api/auth/guest',{method:'POST'})).status,503);assert.equal(f.db.prepare('SELECT count(*) AS n FROM sessions').get().n,0);
 const env={NODE_ENV:'production',PUBLIC_URL:'https://13.54.221.243',OPERATOR_NAME:'Fixture',SUPPORT_EMAIL:'support@fixture.test'};assert.equal(configuration(env).accountsEnabled,true);
 assert.equal(configuration({...env,ANTHROPIC_API_KEY:'sk-ant-usr-not-a-real-key'}).readerEnabled,false);
 assert.equal(configuration({...env,ANTHROPIC_API_KEY:'sk-ant-usr-not-a-real-key',ANTHROPIC_WORKSPACE_ID:'wrkspc_fixture'}).readerEnabled,true);
 assert.throws(()=>configuration({NODE_ENV:'production'}),/Configure/);
});

test('public web deletion authenticates, removes account data and revokes temporary sessions on failure',async t=>{
 const f=await fixture(t);const a=await f.user();
 await f.call('/api/progress',{method:'PUT',token:a.token,body:{state:{xp:10},version:0}});
 const response=await fetch(f.base+'/delete-account');assert.equal(response.status,200);
 const html=await response.text();assert.ok(html.includes('autocomplete="current-password"'));assert.ok(html.includes('type="checkbox" required'));
 const ko=await fetch(f.base+'/delete-account/ko');assert.equal(ko.status,200);assert.ok((await ko.text()).includes('계정 및 데이터 삭제'));
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];let submit;let issuedToken;let failDelete=true;
 const fields={username:{value:'person'},password:{value:'test-password-123'},submit:{disabled:false},result:{textContent:''},deletion:{reportValidity:()=>true,addEventListener:(_,handler)=>{submit=handler;},reset:()=>{},hidden:false}};
 const transport=async(path,options)=>{
  if(path==='/api/account'&&failDelete)return{ok:false};
  const res=await fetch(f.base+path,options);
  if(path==='/api/auth/login'&&res.ok)issuedToken=(await res.clone().json()).token;
  return res;
 };
 runInNewContext(script,{document:{getElementById:id=>fields[id]},fetch:transport});
 await submit({preventDefault(){}});
 assert.ok(!fields.deletion.hidden);assert.equal(fields.password.value,'');assert.equal(fields.submit.disabled,false);
 assert.equal((await f.call('/api/auth/me',{token:issuedToken})).status,401);
 assert.ok(f.db.prepare('SELECT id FROM users WHERE id=?').get(a.profileId));
 failDelete=false;fields.password.value='test-password-123';await submit({preventDefault(){}});
 assert.equal(fields.deletion.hidden,true);assert.equal(fields.password.value,'');
 assert.equal(f.db.prepare('SELECT count(*) AS n FROM users').get().n,0);
 assert.equal(f.db.prepare('SELECT count(*) AS n FROM progress').get().n,0);
 assert.equal(f.db.prepare('SELECT count(*) AS n FROM sessions').get().n,0);
});

test('withdrawing consent or deleting a cloud copy rejects an already-started upload',async t=>{
 const f=await fixture(t);
 for(const [username,path,method,body]of [['pause_race','/api/account/backup-consent','PUT',{enabled:false}],['delete_race','/api/progress','DELETE',undefined]]){
  const a=await f.user(username);const arrived=once(f.server,'request');
  const result=new Promise((resolve,reject)=>{
   const req=httpRequest(f.base+'/api/progress',{method:'PUT',headers:{Authorization:`Bearer ${a.token}`,'Content-Type':'application/json'}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode));});
   req.on('error',reject);req.write('{"state":');
   arrived.then(async()=>{
    try{assert.equal((await f.call(path,{method,body,token:a.token})).status,200);req.end('{"xp":42},"version":0}');}
    catch(e){req.destroy();reject(e);}
   });
  });
  assert.equal(await result,403);
  const cloud=await f.call('/api/progress',{token:a.token});assert.equal(cloud.body.state,null);assert.equal(cloud.body.backupEnabled,false);
 }
});
test('lesson bookings: a learner books a slot, a clash is refused, and cancelling frees it',async t=>{
 const f=await fixture(t);const a=await f.user('learner_a');const b=await f.user('learner_b');
 const slot=new Date(Math.ceil((Date.now()+3*86400000)/1800000)*1800000).toISOString();
 const book=(token,id,extra={})=>f.call('/api/tutoring/bookings',{method:'POST',token,body:{id,startsAt:slot,minutes:60,focus:'tone',note:'Squeaks on high notes',contact:'learner@example.org',...extra}});
 assert.equal((await book(a.token,'bookingaaaa1')).status,201);
 assert.equal((await book(a.token,'bookingaaaa1')).status,200);
 assert.equal((await book(b.token,'bookingbbbb1')).status,409);
 assert.equal((await book(b.token,'bookingaaaa1')).status,403);
 assert.equal((await book(a.token,'bookingaaaa2',{minutes:45})).status,400);
 assert.equal((await book(a.token,'bookingaaaa3',{startsAt:new Date(Date.now()-86400000).toISOString()})).status,400);
 assert.equal((await book(a.token,'bookingaaaa4',{contact:''})).status,400);
 const mine=await f.call('/api/tutoring/bookings',{token:a.token});assert.equal(mine.body.bookings.length,1);assert.equal(mine.body.bookings[0].status,'requested');
 assert.equal((await f.call('/api/tutoring/bookings',{token:b.token})).body.bookings.length,0);
 const taken=await f.call('/api/tutoring/taken',{token:b.token});assert.equal(taken.body.taken.length,1);assert.equal(Object.keys(taken.body.taken[0]).sort().join(),'minutes,startsAt');
 assert.equal((await book(a.token,'bookingaaaa1',{status:'cancelled'})).body.status,'cancelled');
 assert.equal((await book(b.token,'bookingbbbb1',{format:'in-person',school:'Chadwick International'})).status,201);
 const stored=f.db.prepare('SELECT format,school FROM lesson_bookings WHERE id=?').get('bookingbbbb1');assert.equal(stored.format,'in-person');assert.equal(stored.school,null,'a school name from the app is not a school pass');
 assert.equal(f.db.prepare('SELECT format FROM lesson_bookings WHERE id=?').get('bookingaaaa1').format,'video');
 assert.equal((await f.call('/api/tutoring/bookings',{})).status,401);
});
test('teacher admin API: token required, approve, reject frees the slot, learners see app statuses, and new bookings are emailed',async t=>{
 const token='t'.repeat(40);const sent=[];const realFetch=globalThis.fetch;
 globalThis.fetch=async(url,init)=>{if(String(url).startsWith('https://api.resend.com/')){sent.push(JSON.parse(init.body));return new Response('{}',{status:200});}return realFetch(url,init);};
 t.after(()=>{globalThis.fetch=realFetch;});
 const f=await fixture(t,{adminToken:token,resendKey:'re_test',lessonNotifyEmail:'teacher@example.org'});
 const a=await f.user('learner_a');const b=await f.user('learner_b');
 const slot=new Date(Math.ceil((Date.now()+3*86400000)/1800000)*1800000).toISOString();
 const book=(tok,id)=>f.call('/api/tutoring/bookings',{method:'POST',token:tok,body:{id,startsAt:slot,minutes:60,focus:'tone',note:'<b>hi</b>',contact:'learner@example.org'}});
 assert.equal((await book(a.token,'bookingaaaa1')).status,201);
 await new Promise(r=>setTimeout(r,50));
 assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['teacher@example.org']);assert.ok(sent[0].html.includes('관리자 로그인'));assert.ok(!sent[0].html.includes('<b>hi</b>'));
 assert.equal(sent[0].reply_to,'learner@example.org');assert.ok(sent[0].html.includes('learner_a'));assert.ok(sent[0].text.includes('학생 이메일: learner@example.org'));
 assert.equal((await f.call('/api/admin/bookings')).status,401);
 assert.equal((await f.call('/api/admin/bookings',{token:a.token})).status,401);
 const list=await f.call('/api/admin/bookings',{token});assert.equal(list.status,200);assert.equal(list.body.bookings[0].contact,'learner@example.org');assert.equal(list.body.bookings[0].account,'learner_a');
 assert.equal((await f.call('/api/admin/bookings/bookingaaaa1',{method:'POST',token,body:{status:'bogus'}})).status,400);
 assert.equal((await f.call('/api/admin/bookings/bookingaaaa1',{method:'POST',token,body:{status:'rejected'}})).status,200);
 assert.equal((await f.call('/api/tutoring/bookings',{token:a.token})).body.bookings[0].status,'cancelled');
 assert.equal((await f.call('/api/tutoring/taken',{token:b.token})).body.taken.length,0);
 assert.equal((await book(b.token,'bookingbbbb1')).status,201);
 assert.equal((await f.call('/api/admin/bookings/bookingbbbb1',{method:'POST',token,body:{status:'confirmed'}})).status,200);
 assert.equal((await f.call('/api/admin/bookings/bookingbbbb1',{method:'POST',token,body:{status:'completed'}})).status,200);
 assert.equal((await f.call('/api/tutoring/bookings',{token:b.token})).body.bookings[0].status,'confirmed');
 assert.equal((await f.call('/api/admin/bookings/nosuchbooking',{method:'POST',token,body:{status:'confirmed'}})).status,404);
});
test('lesson fees: prices are offered, the bank account is shown only on confirmed lessons that cost something',async t=>{
 const token='t'.repeat(40);
 const f=await fixture(t,{adminToken:token,lessonPay:{price30:30000,price60:55000,bank:'국민은행',account:'123-45-6789',holder:'최찬석'}});
 const a=await f.user('payer_a');
 const taken=await f.call('/api/tutoring/taken',{token:a.token});assert.deepEqual(taken.body.prices,{30:30000,60:55000});assert.equal(taken.body.currency,'KRW');
 const slot=new Date(Math.ceil((Date.now()+3*86400000)/1800000)*1800000).toISOString();
 const made=await f.call('/api/tutoring/bookings',{method:'POST',token:a.token,body:{id:'paybooking01',startsAt:slot,minutes:60,focus:'tone',note:'',contact:'learner@example.org'}});
 assert.equal(made.status,201);assert.equal(made.body.amount,55000);
 assert.equal((await f.call('/api/tutoring/bookings',{token:a.token})).body.bookings[0].pay,null);
 await f.call('/api/admin/bookings/paybooking01',{method:'POST',token,body:{status:'confirmed'}});
 assert.deepEqual((await f.call('/api/tutoring/bookings',{token:a.token})).body.bookings[0].pay,{bank:'국민은행',account:'123-45-6789',holder:'최찬석',amount:55000});
 const later=new Date(Date.parse(slot)+86400000).toISOString();
 await f.call('/api/tutoring/bookings',{method:'POST',token:a.token,body:{id:'paybooking02',startsAt:later,minutes:30,focus:'tone',note:'',contact:'x@example.org',school:'Chadwick International'}});
 await f.call('/api/admin/bookings/paybooking02',{method:'POST',token,body:{status:'confirmed'}});
 // A school name alone proves nothing (a free lesson needs a school pass; see the school email test).
 const named=(await f.call('/api/tutoring/bookings',{token:a.token})).body.bookings.find(x=>x.id==='paybooking02');assert.equal(named.pay.amount,30000);
});
test('admin API is off without a long enough token',async t=>{
 const f=await fixture(t,{adminToken:''});
 assert.equal((await f.call('/api/admin/bookings',{token:''})).status,404);
});
test('installs are counted once each and shown to the admin only',async t=>{
 const token='t'.repeat(40);const f=await fixture(t,{adminToken:token});
 const id='0123456789abcdef0123';
 assert.equal((await f.call('/api/installs',{method:'POST',body:{id,platform:'ios'}})).status,201);
 assert.equal((await f.call('/api/installs',{method:'POST',body:{id,platform:'ios'}})).status,201);
 assert.equal((await f.call('/api/installs',{method:'POST',body:{id:'fedcba9876543210fedc',platform:'android'}})).status,201);
 assert.equal((await f.call('/api/installs',{method:'POST',body:{id:'short',platform:'ios'}})).status,400);
 assert.equal((await f.call('/api/installs',{method:'POST',body:{id:'aaaaaaaaaaaaaaaaaaaa',platform:'windows'}})).status,400);
 assert.equal((await f.call('/api/installs')).status,405);
 assert.equal((await f.call('/api/admin/stats')).status,401);
 const stats=await f.call('/api/admin/stats',{token});assert.equal(stats.status,200);
 assert.deepEqual(stats.body.installs,{total:2,ios:1,android:1,today:2,last7Days:2});
 assert.equal(stats.body.accounts,0);assert.equal(stats.body.bookings,0);
});
test('teacher can block times: learners see them taken, cannot book them, and unblocking frees them',async t=>{
 const token='t'.repeat(40);const f=await fixture(t,{adminToken:token});const a=await f.user('learner_c');
 const start=Math.ceil((Date.now()+3*86400000)/1800000)*1800000;const end=start+2*3600000;
 assert.equal((await f.call('/api/admin/blocks',{method:'POST',body:{startsAt:start,endsAt:end}})).status,401);
 assert.equal((await f.call('/api/admin/blocks',{method:'POST',token,body:{startsAt:end,endsAt:start}})).status,400);
 assert.equal((await f.call('/api/admin/blocks',{method:'POST',token,body:{startsAt:start+60000,endsAt:end}})).status,400);
 const made=await f.call('/api/admin/blocks',{method:'POST',token,body:{startsAt:start,endsAt:end,note:'concert'}});assert.equal(made.status,201);assert.equal(made.body.overlapping,0);
 const list=await f.call('/api/admin/blocks',{token});assert.equal(list.body.blocks.length,1);assert.equal(list.body.blocks[0].note,'concert');
 const taken=(await f.call('/api/tutoring/taken',{token:a.token})).body.taken;assert.deepEqual(taken,[{startsAt:start,minutes:120}]);
 const book=(id,at)=>f.call('/api/tutoring/bookings',{method:'POST',token:a.token,body:{id,startsAt:new Date(at).toISOString(),minutes:30,focus:'tone',contact:'c@example.org'}});
 assert.equal((await book('blockedaaaa1',start+3600000)).status,409);
 assert.equal((await book('blockedaaaa2',end)).status,201);
 assert.equal((await f.call('/api/admin/blocks/'+made.body.id,{method:'DELETE',token})).status,200);
 assert.equal((await f.call('/api/admin/blocks/'+made.body.id,{method:'DELETE',token})).status,404);
 assert.equal((await book('blockedaaaa3',start+3600000)).status,201);
});
test('admin account: created from server settings, logs in normally, and only it reaches the admin API',async t=>{
 const f=await fixture(t,{adminToken:'',adminUser:'admin',adminPassword:'pw-for-test'});
 const login=(username,password)=>f.call('/api/auth/login',{method:'POST',body:{username,password}});
 assert.equal((await login('admin','wrong-password')).status,401);
 const ok=await login('admin','pw-for-test');assert.equal(ok.status,200);assert.equal(ok.body.admin,true);
 assert.equal((await f.call('/api/auth/me',{token:ok.body.token})).body.admin,true);
 assert.equal((await f.call('/api/admin/stats',{token:ok.body.token})).status,200);
 assert.equal((await f.call('/api/admin/bookings',{token:ok.body.token})).status,200);
 const a=await f.user('learner_c');assert.equal((await f.call('/api/admin/stats',{token:a.token})).status,401);
 assert.equal((await login('learner_c','test-password-123')).body.admin,false);
 assert.equal((await f.call('/api/auth/signup',{method:'POST',body:{username:'admin',password:'another-password',termsVersion:POLICY_VERSION,backupConsentVersion:POLICY_VERSION}})).status,409);
 assert.equal((await f.call('/api/admin/login',{method:'POST',body:{username:'admin',password:'pw-for-test'}})).status,401);
 const {ensureAdminAccount}=await import('../src/tutoring.mjs');
 await ensureAdminAccount(f.db,{adminUser:'admin',adminPassword:'a-new-password'});
 assert.equal((await f.call('/api/admin/stats',{token:ok.body.token})).status,401);
 assert.equal((await login('admin','a-new-password')).status,200);
 assert.equal(f.db.prepare("SELECT count(*) AS n FROM users WHERE username='admin'").get().n,1);
});
test('admin account management: list, details, temporary password, sign-out, suspend, delete, support replies, reports and the log',async t=>{
 const f=await fixture(t,{adminToken:'',adminUser:'admin',adminPassword:'pw-for-test'});
 const adm=(await f.call('/api/auth/login',{method:'POST',body:{username:'admin',password:'pw-for-test'}})).body.token;
 const a=await f.user('learner_d');const b=await f.user('learner_e');
 // Only the admin.
 assert.equal((await f.call('/api/admin/users',{token:a.token})).status,401);
 const list=await f.call('/api/admin/users?q=learner',{token:adm});assert.equal(list.status,200);assert.equal(list.body.total,2);
 assert.equal((await f.call('/api/admin/users?q=%25',{token:adm})).body.total,0);
 const detail=await f.call('/api/admin/users/'+a.profileId,{token:adm});assert.equal(detail.status,200);assert.equal(detail.body.user.username,'learner_d');
 // Temporary password: old password and sessions stop working, the new one logs in.
 const temp=await f.call('/api/admin/users/'+a.profileId+'/password',{method:'POST',token:adm});assert.equal(temp.status,200);
 assert.equal((await f.call('/api/auth/me',{token:a.token})).status,401);
 assert.equal((await f.call('/api/auth/login',{method:'POST',body:{username:'learner_d',password:'test-password-123'}})).status,401);
 const back=await f.call('/api/auth/login',{method:'POST',body:{username:'learner_d',password:temp.body.password}});assert.equal(back.status,200);
 // Sign out everywhere.
 assert.equal((await f.call('/api/admin/users/'+a.profileId+'/signout',{method:'POST',token:adm})).body.ended,1);
 assert.equal((await f.call('/api/auth/me',{token:back.body.token})).status,401);
 // Suspend and lift.
 assert.equal((await f.call('/api/admin/users/'+b.profileId+'/suspend',{method:'POST',token:adm,body:{suspended:true}})).status,200);
 assert.equal((await f.call('/api/auth/me',{token:b.token})).status,401);
 const blogin=await f.call('/api/auth/login',{method:'POST',body:{username:'learner_e',password:'test-password-123'}});assert.equal(blogin.body.restricted,true);
 assert.equal((await f.call('/api/tutoring/taken',{token:blogin.body.token})).status,403);
 assert.equal((await f.call('/api/admin/users/'+b.profileId+'/suspend',{method:'POST',token:adm,body:{suspended:false}})).status,200);
 assert.equal((await f.call('/api/tutoring/taken',{token:blogin.body.token})).status,200);
 // The admin account itself can't be changed here.
 const adminId=f.db.prepare("SELECT id FROM users WHERE username='admin'").get().id;
 assert.equal((await f.call('/api/admin/users/'+adminId+'/password',{method:'POST',token:adm})).status,409);
 // Support: a learner writes, the admin replies, the learner reads it.
 assert.equal((await f.call('/api/support',{method:'POST',token:blogin.body.token,body:{category:'account',message:'I cannot find my scores.',privacyVersion:POLICY_VERSION}})).status,201);
 const open=await f.call('/api/admin/tickets',{token:adm});assert.equal(open.body.tickets.length,1);assert.equal(open.body.tickets[0].account,'learner_e');
 assert.equal((await f.call('/api/admin/tickets/'+open.body.tickets[0].id,{method:'POST',token:adm,body:{response:''}})).status,400);
 assert.equal((await f.call('/api/admin/tickets/'+open.body.tickets[0].id,{method:'POST',token:adm,body:{response:'Log in again and they come back.'}})).status,200);
 assert.equal((await f.call('/api/support',{token:blogin.body.token})).body.tickets[0].response,'Log in again and they come back.');
 assert.equal((await f.call('/api/admin/tickets',{token:adm})).body.tickets.length,0);
 // Reports: reviewed.
 assert.equal((await f.call('/api/room/report',{method:'POST',token:blogin.body.token,body:{target:a.profileId,reason:'spam'}})).status,201);
 const reps=await f.call('/api/admin/reports',{token:adm});assert.equal(reps.body.reports[0].targetName,'learner_d');assert.equal(reps.body.reports[0].reviewed,false);
 assert.equal((await f.call('/api/admin/reports/'+reps.body.reports[0].id,{method:'POST',token:adm})).status,200);
 assert.equal((await f.call('/api/admin/stats',{token:adm})).body.newReports,0);
 // Delete: needs the account ID typed.
 assert.equal((await f.call('/api/admin/users/'+a.profileId,{method:'DELETE',token:adm,body:{confirm:'learner_e'}})).status,400);
 assert.equal((await f.call('/api/admin/users/'+a.profileId,{method:'DELETE',token:adm,body:{confirm:'learner_d'}})).status,200);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM users WHERE id=?').get(a.profileId).n,0);
 const actions=(await f.call('/api/admin/log',{token:adm})).body.entries.map(e=>e.action);
 for(const x of ['password','signout','suspend','unsuspend','reply','review','delete'])assert.ok(actions.includes(x),x);
});
test('school email check: a code goes to the school address, the right code signs a pass, and only a pass makes lessons free',async t=>{
 const sent=[];const realFetch=globalThis.fetch;
 globalThis.fetch=async(url,init)=>{if(String(url).startsWith('https://api.resend.com/')){sent.push(JSON.parse(init.body));return new Response('{}',{status:200});}return realFetch(url,init);};
 t.after(()=>{globalThis.fetch=realFetch;});
 const admin='t'.repeat(40);
 const f=await fixture(t,{adminToken:admin,resendKey:'re_test',mailFrom:'ClariBuddy <school@mail.example.net>',lessonPay:{price30:30000,price60:55000,bank:'B',account:'1',holder:'H'}});
 const guest=(await f.call('/api/auth/guest',{method:'POST'})).body;const other=(await f.call('/api/auth/guest',{method:'POST'})).body;
 const partners=await f.call('/api/school/partners');assert.equal(partners.status,200);assert.deepEqual(partners.body.schools,[{school:'Chadwick International',domains:['chadwickinternational.org']}]);
 assert.equal((await f.call('/api/school/email',{method:'POST',body:{email:'kid@chadwickinternational.org'}})).status,401);
 assert.equal((await f.call('/api/school/email',{method:'POST',token:guest.token,body:{email:'not an email'}})).status,400);
 assert.equal((await f.call('/api/school/email',{method:'POST',token:guest.token,body:{email:'kid@gmail.com'}})).status,422);
 assert.equal((await f.call('/api/school/email',{method:'POST',token:guest.token,body:{email:'kid@notchadwickinternational.org'}})).status,422);
 const asked=await f.call('/api/school/email',{method:'POST',token:guest.token,body:{email:' Kid@Students.ChadwickInternational.org ',lang:'ko'}});
 assert.equal(asked.status,200);assert.equal(asked.body.school,'Chadwick International');
 assert.equal(sent.length,1);assert.deepEqual(sent[0].to,['kid@students.chadwickinternational.org']);assert.ok(sent[0].subject.startsWith('ClariBuddy 학교 인증 코드'));
 const code=/\d{6}/.exec(sent[0].subject)[0];const wrong=code==='000000'?'111111':'000000';
 // Nothing on the server holds the address.
 const tables=()=>JSON.stringify([f.db.prepare('SELECT * FROM school_codes').all(),f.db.prepare('SELECT * FROM school_passes').all(),f.db.prepare('SELECT * FROM limits').all()]);
 assert.ok(!tables().toLowerCase().includes('kid'));
 assert.equal((await f.call('/api/school/verify',{method:'POST',token:other.token,body:{code}})).status,410,'a code belongs to the device that asked');
 assert.equal((await f.call('/api/school/verify',{method:'POST',token:guest.token,body:{code:wrong}})).status,400);
 const ok=await f.call('/api/school/verify',{method:'POST',token:guest.token,body:{code}});
 assert.equal(ok.status,200);assert.equal(ok.body.school,'Chadwick International');assert.ok(ok.body.expiresAt>Date.now()+300*86400000);
 assert.equal((await f.call('/api/school/verify',{method:'POST',token:guest.token,body:{code}})).status,410,'a code works once');
 assert.ok(!tables().toLowerCase().includes('kid'));
 assert.equal((await f.call('/api/school/check',{method:'POST',body:{pass:ok.body.pass}})).body.valid,true);
 assert.equal((await f.call('/api/school/check',{method:'POST',body:{pass:ok.body.pass.slice(0,-3)+'abc'}})).body.valid,false);
 // Lessons: free with the pass, full price with just a school name.
 const slot=(d)=>new Date(Math.ceil((Date.now()+d*86400000)/1800000)*1800000).toISOString();
 const book=(id,d,extra)=>f.call('/api/tutoring/bookings',{method:'POST',token:other.token,body:{id,startsAt:slot(d),minutes:60,focus:'tone',note:'',contact:'learner@example.org',...extra}});
 const free=await book('schoolfree01',3,{schoolPass:ok.body.pass});assert.equal(free.body.amount,0);
 assert.equal((await f.call('/api/admin/bookings/schoolfree01',{method:'POST',token:admin,body:{status:'confirmed'}})).status,200);
 assert.equal((await f.call('/api/tutoring/bookings',{token:other.token})).body.bookings.find(x=>x.id==='schoolfree01').pay,null,'nothing to pay for a school lesson');
 assert.equal(f.db.prepare('SELECT school FROM lesson_bookings WHERE id=?').get('schoolfree01').school,'Chadwick International');
 assert.equal((await book('schoolpaid01',4,{school:'Chadwick International'})).body.amount,55000);
 // The teacher manages partner schools; removing one ends its passes.
 assert.equal((await f.call('/api/admin/schools',{token:guest.token})).status,401);
 const listed=await f.call('/api/admin/schools',{token:admin});assert.equal(listed.body.schools[0].verified,1);
 assert.equal((await f.call('/api/admin/schools',{method:'POST',token:admin,body:{domain:'not a domain',school:'X'}})).status,400);
 assert.equal((await f.call('/api/admin/schools',{method:'POST',token:admin,body:{domain:'@SFS.or.kr',school:'Seoul Foreign School'}})).status,201);
 assert.equal((await f.call('/api/school/partners')).body.schools.length,2);
 assert.equal((await f.call('/api/admin/schools/chadwickinternational.org',{method:'DELETE',token:admin})).status,200);
 assert.equal((await f.call('/api/school/check',{method:'POST',body:{pass:ok.body.pass}})).body.valid,false);
 assert.equal((await book('schoolgone01',5,{schoolPass:ok.body.pass})).body.amount,55000);
 assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM admin_log WHERE action LIKE 'school-%'").get().n,2);
});
test('school email check is refused in production until a real sender is set, and a lost code cannot be guessed',async t=>{
 const f=await fixture(t,{production:true,resendKey:'re_test',mailFrom:'ClariBuddy <onboarding@resend.dev>'});
 const guest=(await f.call('/api/auth/guest',{method:'POST'})).body;
 assert.equal((await f.call('/api/school/partners')).body.emailReady,false);
 assert.equal((await f.call('/api/school/email',{method:'POST',token:guest.token,body:{email:'kid@chadwickinternational.org'}})).status,503);
 f.db.prepare("INSERT INTO school_codes(owner,email_hash,domain,code_hash,tries,expires_at) VALUES (?,?,?,?,0,?)").run(guest.profileId,'h','chadwickinternational.org','nope',Date.now()+60000);
 for(let i=0;i<5;i++)assert.equal((await f.call('/api/school/verify',{method:'POST',token:guest.token,body:{code:'123456'}})).status,400);
 assert.equal((await f.call('/api/school/verify',{method:'POST',token:guest.token,body:{code:'123456'}})).status,429);
 assert.equal((await f.call('/api/school/verify',{method:'POST',token:guest.token,body:{code:'123456'}})).status,410);
});
