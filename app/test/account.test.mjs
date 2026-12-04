import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApplication } from '../../server/src/app.mjs';
import { configuration } from '../../server/src/config.mjs';

test('app account client preserves guest progress, restores backup, resolves conflicts and clears logout state',async t=>{
  const backend=await createApplication({...configuration({}),dbPath:':memory:'});
  backend.server.listen(0,'127.0.0.1');await once(backend.server,'listening');
  t.after(()=>backend.close());
  process.env.EXPO_PUBLIC_API_URL=`http://127.0.0.1:${backend.server.address().port}`;
  globalThis.__DEV__=true;
  const client=await import('../src/online/client.ts');
  const account=await import('../src/online/account.ts');
  const store=await import('../src/storage/localStore.ts');
  await account.startAccountSync();
  await store.completeOnboarding('beginner');
  const guest=await client.ensureSession();assert.equal(guest.kind,'guest');
  const signup=await account.signUp('test_person','test-password-123');assert.equal(signup.ok,true);assert.ok(signup.recoveryCode);
  const signed=client.peekSession();assert.equal(signed.username,'test_person');
  assert.equal((await client.request('/api/progress')).state.onboardingComplete,true);
  assert.equal((await client.request('/api/auth/me',{token:guest.token}).catch(e=>e)).status,401);
  await store.setDailyGoal(80);
  await account.resolveBackup('device');
  assert.equal((await client.request('/api/progress')).state.dailyGoal,80);
  // A second device wins a newer version; the client must retain its own edit
  // and refuse to overwrite either copy until the user chooses.
  const remote=await client.request('/api/progress');
  await client.request('/api/progress',{method:'PUT',body:{state:{...remote.state,dailyGoal:20},version:remote.version}});
  await store.setDailyGoal(50);
  await assert.rejects(()=>account.signOut(),/another device/);
  assert.equal(client.peekSession().username,'test_person');
  assert.equal((await store.loadLocalState()).dailyGoal,50);
  assert.equal((await client.request('/api/progress')).state.dailyGoal,20);
  await account.resolveBackup('cloud');
  assert.equal((await store.loadLocalState()).dailyGoal,20);
  await account.setBackupEnabled(false);
  await store.setDailyGoal(80);
  assert.equal((await client.request('/api/progress')).state.dailyGoal,20);
  await account.setBackupEnabled(true);
  assert.equal((await client.request('/api/progress')).state.dailyGoal,80);
  await account.resolveBackup('cloud');
  await account.deleteCloudBackup();
  assert.equal((await client.request('/api/progress')).state,null);
  await account.setBackupEnabled(true);
  await store.setDailyGoal(20);await account.resolveBackup('device');
  await account.signOut();
  assert.equal(client.peekSession(),null);
  assert.equal((await store.loadLocalState()).dailyGoal,30);
  assert.equal((await client.request('/api/auth/me',{token:signed.token}).catch(e=>e)).status,401);
  // A wrong password cannot replace the current device state or identity.
  assert.equal((await account.signIn('test_person','wrong')).ok,false);
  assert.equal(client.peekSession(),null);
  assert.equal((await account.signIn('test_person','test-password-123')).ok,true);
  assert.equal((await store.loadLocalState()).dailyGoal,20);
  await account.signOut();
});
