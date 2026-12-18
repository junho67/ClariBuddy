import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { openStore, takeLimit } from './store.mjs';
import { digest, validPassword, hashPassword, checkPassword, sessionFor, recoveryCode } from './auth.mjs';
import { attachPresence } from './presence.mjs';
import { readScore, BadRequest } from './reader.mjs';
import { legalPage, legalData, POLICY_VERSION } from './legal.mjs';
import { handleAccountAuth } from './accounts.mjs';
import { eraseIdentity, handlePrivacy } from './privacy.mjs';
import { deletionPage } from './deletion.mjs';
import { ensureAdminTables } from './adminUsers.mjs';
import { ensureTutoringTables, ensureAdminAccount, handleTutoring, handleAdmin } from './tutoring.mjs';
import { ensureInstallsTable, handleInstalls } from './installs.mjs';
import { ensureSchoolTables, handleSchool } from './schools.mjs';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const json = (res, status, data) => {
  if (!res.destroyed && !res.writableEnded) { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); }
};
async function bodyOf(req, maximum = 1024 * 1024) {
  if (!String(req.headers['content-type']).startsWith('application/json')) fail(415, 'Send JSON.');
  if (Number(req.headers['content-length'] ?? 0) > maximum) fail(413, 'The upload is too large.');
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maximum) fail(413, 'The upload is too large.');
    chunks.push(chunk);
  }
  try {
    const result = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!result || typeof result !== 'object' || Array.isArray(result)) fail(400, 'Send a JSON object.');
    return result;
  } catch (e) { if (e instanceof HttpError) throw e; fail(400, 'Invalid JSON.'); }
}

export async function createApplication(config, overrides = {}) {
  const db = openStore(config.dbPath);
  ensureTutoringTables(db);
  ensureSchoolTables(db);
  ensureInstallsTable(db);
  ensureAdminTables(db);
  await ensureAdminAccount(db, config);
  const reader = overrides.reader ?? readScore;
  // Constant dummy hash makes missing-account login take the password-hash path too.
  const dummy = await hashPassword(randomUUID());
  let activeReads = 0;
  const rate = (key, max, ms = 3600000) => { if (!takeLimit(db, key, max, ms)) fail(429, 'Too many requests. Please try again later.'); };
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://local').pathname;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    if (config.production && config.serviceMode !== 'setup') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    try {
      const origin = req.headers.origin;
      if (origin) {
        if (!config.allowedOrigins.includes(origin) && !(pathname.startsWith('/vision/') && origin === 'https://claribuddy.local')) fail(403, 'Origin is not allowed.');
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.writeHead(204); res.end(); return;
      }
      const forwarded = config.trustProxy ? req.headers['x-forwarded-for'] : null;
      const ip = digest(typeof forwarded === 'string' ? forwarded.split(',').at(-1).trim() : (req.socket.remoteAddress ?? 'unknown'));
      rate(`http:${ip}`, 600, 60000);
      if (req.method === 'GET' && pathname === '/health') {
        db.prepare('SELECT 1').get();
        return json(res, 200, { ok: true, mode: config.serviceMode, ready: config.serviceMode !== 'setup' });
      }
      if (req.method === 'GET' && pathname === '/api/config') return json(res, 200, { authMode: 'username-recovery', mode: config.serviceMode, accountsEnabled: config.accountsEnabled, roomEnabled: config.serviceMode !== 'setup', policyVersion: POLICY_VERSION, readerEnabled: config.readerEnabled, supportEmail: config.supportEmail });
      if (config.serviceMode === 'setup') {
        if (req.method === 'GET' && pathname === '/') {
          res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
          res.end('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ClariBuddy 서버 설치 확인</title><style>body{font:18px/1.7 system-ui;max-width:720px;margin:70px auto;padding:24px;color:#18213a}h1{line-height:1.3}a{color:#2459a9}</style><h1>ClariBuddy 서버가 설치되었습니다</h1><p>API, SQLite 데이터베이스와 프록시가 실행 중입니다.</p><p>현재는 초기 설정 단계입니다. 운영용 HTTPS 도메인, 이메일 발송과 운영자 정보 설정 후 앱 서비스를 활성화합니다.</p><p>초기 설정 단계에서는 회원가입, 로그인, 진도 백업, 악보 업로드와 연습실 접속을 받지 않습니다.</p><p><a href="/health">서버 상태 확인</a></p></html>'); return;
        }
        fail(503,'Server installation is complete. Online features will be enabled after HTTPS and service configuration.');
      }
      if(req.method==='GET'&&/^\/api\/legal\/(privacy|terms|support)(\/ko)?$/.test(pathname)){
        const parts=pathname.split('/');return json(res,200,legalData(parts[3],config,parts[4]??'en'));
      }
      if(req.method==='GET'&&['/delete-account','/delete-account/ko'].includes(pathname)){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
        res.end(deletionPage(config,pathname.endsWith('/ko')?'ko':'en'));return;
      }
      if(req.method==='GET'&&['/','/privacy','/terms','/support','/privacy/ko','/terms/ko','/support/ko'].includes(pathname)){
        const parts=pathname.split('/');const html=legalPage(parts[1]||'support',config,parts[2]??'en');
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);return;
      }
      if (req.method === 'GET' && pathname.startsWith('/vision/')) {
        // Explicit allowlist prevents traversal and exposing package or server files.
        const files = {
          '/vision/vision_bundle.mjs': ['../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs','text/javascript'],
          '/vision/wasm/vision_wasm_internal.js': ['../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js','text/javascript'],
          '/vision/wasm/vision_wasm_internal.wasm': ['../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm','application/wasm'],
          '/vision/wasm/vision_wasm_nosimd_internal.js': ['../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js','text/javascript'],
          '/vision/wasm/vision_wasm_nosimd_internal.wasm': ['../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm','application/wasm'],
          '/vision/hand_landmarker.task': ['../public/vision/hand_landmarker.task','application/octet-stream'],
        };
        const item = files[pathname]; if (!item) fail(404, 'Not found.');
        const path = new URL(item[0], import.meta.url);
        let info; try { info = await stat(path); } catch { fail(503, 'Hand-tracking files are not installed.'); }
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.writeHead(200, { 'Content-Type': item[1], 'Content-Length': info.size });
        // Honour backpressure and avoid allocating a model-sized buffer per client.
        const source = createReadStream(path);
        source.on('error', () => res.destroy());
        res.once('close', () => source.destroy());
        source.pipe(res); return;
      }
      if (await handleAdmin({ req, res, pathname, url: new URL(req.url ?? '/', 'http://local'), db, config, bodyOf, json, fail, rate, ip, presence })) return;
      if (await handleInstalls({ req, res, pathname, db, bodyOf, json, fail, rate, ip })) return;
      const raw = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
      const session = sessionFor(db, raw);
      if (pathname.startsWith('/api/auth/')) return await handleAccountAuth({req,res,pathname,session,db,config,bodyOf,json,fail,rate,ip,dummy,presence});
      if (await handleSchool({ req, res, pathname, session, db, config, bodyOf, json, fail, rate, ip })) return;
      if (!session) fail(401, 'Please reconnect or log in again.');
      if((session.banned||session.identity_banned)&&!pathname.startsWith('/api/account')&&pathname!=='/api/support'&&!(pathname==='/api/progress'&&['GET','DELETE'].includes(req.method)))fail(403,'This identity is restricted. You can still export data, contact support and delete your account.');
      if(await handlePrivacy({req,res,pathname,session,db,bodyOf,json,fail,rate,ip,presence}))return;
      if(await handleTutoring({req,res,pathname,session,db,config,bodyOf,json,fail,rate}))return;
      if (pathname === '/api/progress') {
        if (!session.user_id) fail(403, 'Log in to back up progress.');
        if (req.method === 'GET') {
          const row = db.prepare('SELECT state,version FROM progress WHERE user_id=?').get(session.user_id);
          return json(res, 200, { state: row ? JSON.parse(row.state) : null, version: row?.version ?? 0, backupEnabled:!!session.backup_enabled&&!session.banned&&!session.identity_banned });
        }
        if(req.method==='DELETE'){
          db.exec('BEGIN IMMEDIATE');
          try{
            db.prepare('DELETE FROM progress WHERE user_id=?').run(session.user_id);
            db.prepare('UPDATE users SET backup_enabled=0 WHERE id=?').run(session.user_id);
            db.prepare('DELETE FROM consents WHERE user_id=? AND kind=?').run(session.user_id,'cloud-backup');
            db.exec('COMMIT');
          }catch(e){db.exec('ROLLBACK');throw e;}
          return json(res,200,{ok:true,backupEnabled:false});
        }
        if (req.method === 'PUT') {
          if(session.banned||session.identity_banned)fail(403,'This identity is restricted.');
          if(!session.backup_enabled)fail(403,'Cloud backup is paused. Enable backup in account settings to upload progress.');
          const body = await bodyOf(req);
          if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state) || !Number.isInteger(body.version) || body.version < 0) fail(400, 'Invalid progress.');
          const state = JSON.stringify(body.state);
          // A user may withdraw consent or delete the cloud copy while this
          // request is still receiving its body. Check current state, not the
          // authentication snapshot taken before the asynchronous body read.
          const owner = db.prepare('SELECT backup_enabled,banned FROM users WHERE id=?').get(session.user_id);
          if (!owner?.backup_enabled || owner.banned || db.prepare('SELECT id FROM identity_bans WHERE id=?').get(session.profile_id)) fail(403, 'Cloud backup is paused or this identity is restricted.');
          const current = db.prepare('SELECT version FROM progress WHERE user_id=?').get(session.user_id);
          if ((current?.version ?? 0) !== body.version) fail(409, 'Progress changed on another device. Reload the cloud backup before saving.');
          const version = body.version + 1;
          db.prepare(`INSERT INTO progress VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,version=excluded.version,updated_at=excluded.updated_at`).run(session.user_id,state,version,Date.now());
          return json(res, 200, { version });
        }
      }
      if (req.method === 'DELETE' && pathname === '/api/account') {
        if (!session.user_id) fail(403, 'No account is signed in.');
        const body = await bodyOf(req,8192);
        const user = db.prepare('SELECT password FROM users WHERE id=?').get(session.user_id);
        if (!user || !(await checkPassword(body.password,user.password))) fail(401, 'Enter your current password to delete the account.');
        eraseIdentity(db,session.user_id,true);
        presence.disconnect(session.profile_id);
        return json(res,200,{ok:true});
      }
      if (req.method === 'POST' && pathname === '/api/room/block') {
        const b = await bodyOf(req,8192);
        if (typeof b.target !== 'string' || b.target.length > 64 || b.target === session.profile_id) fail(400,'Choose another participant.');
        if (b.remove === true) db.prepare('DELETE FROM blocks WHERE owner=? AND target=?').run(session.profile_id,b.target);
        else db.prepare('INSERT OR IGNORE INTO blocks VALUES (?,?)').run(session.profile_id,b.target);
        presence.broadcast(); return json(res,200,{ok:true});
      }
      if (req.method === 'GET' && pathname === '/api/room/blocks') {
        return json(res,200,{targets:db.prepare('SELECT target FROM blocks WHERE owner=?').all(session.profile_id).map(r=>r.target)});
      }
      if (req.method === 'POST' && pathname === '/api/room/report') {
        rate(`reports:${session.profile_id}`,10,86400000);
        const b = await bodyOf(req,8192);
        if (typeof b.target !== 'string' || b.target.length > 64 || b.target === session.profile_id || !['harassment','spam','other'].includes(b.reason)) fail(400,'Choose a participant and report reason.');
        const reportId=randomUUID();const now=Date.now();
        db.prepare('INSERT INTO reports VALUES (?,?,?,?,?,0)').run(reportId,session.profile_id,b.target,b.reason,now);
        db.prepare('INSERT INTO support_tickets(id,owner,category,message,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(reportId,session.profile_id,'safety',`Practice room report: ${b.reason}. Participant blocked.`,now,now);
        db.prepare('INSERT OR IGNORE INTO blocks VALUES (?,?)').run(session.profile_id,b.target);
        presence.broadcast(); return json(res,201,{ok:true});
      }
      if (req.method === 'POST' && pathname === '/api/read') {
        if (!config.readerEnabled) fail(503,'Score recognition is temporarily unavailable. You can import MusicXML or MIDI instead.');
        if (activeReads >= config.readerConcurrency) fail(503,'The score reader is busy. Try again in a moment.');
        rate(`reader-ip:${ip}`,config.readerDaily,86400000);
        rate(`reader:${session.profile_id}`,config.readerDaily,86400000);
        rate('reader-global',config.readerGlobalDaily,86400000);
        activeReads++;
        const controller = new AbortController();
        const timer = setTimeout(()=>controller.abort(),120000);
        const abort = () => { if (!res.writableEnded) controller.abort(); };
        res.on('close',abort);
        try {
          const b = await bodyOf(req,30*1024*1024);
          if (b.aiConsentVersion !== POLICY_VERSION) fail(400,'Agree to send this score to Anthropic before uploading.');
          const result = await reader(b.pages,config,controller.signal);
          return json(res,200,result);
        } finally { clearTimeout(timer); res.off('close',abort); activeReads--; }
      }
      fail(404,'Not found.');
    } catch (error) {
      const status = error instanceof HttpError ? error.status : error instanceof BadRequest ? 400 : 503;
      // Never log request bodies, emails, tokens, provider errors or uploaded scores.
      if (status >= 500) console.error(`request failed (${status})`);
      json(res,status,{error:status < 500 ? error.message : 'The service is temporarily unavailable. Please try again later.'});
    }
  });
  server.requestTimeout = 130000;
  server.headersTimeout = 15000;
  server.maxRequestsPerSocket = 200;
  const presence = attachPresence(server,db,config);
  const cleanup = setInterval(() => {
    const now = Date.now();
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now);
    db.prepare('DELETE FROM mail_tokens WHERE expires_at<=?').run(now);
    db.prepare('DELETE FROM limits WHERE expires_at<=?').run(now);
    db.prepare('DELETE FROM users WHERE verified=0 AND username IS NULL AND created_at<?').run(now-7*86400000);
    db.prepare('DELETE FROM support_tickets WHERE updated_at<?').run(now-30*86400000);
    db.prepare('DELETE FROM reports WHERE created_at<?').run(now-30*86400000);
    db.prepare('DELETE FROM identity_bans WHERE created_at<?').run(now-30*86400000);
    db.prepare('DELETE FROM blocks WHERE owner NOT IN (SELECT id FROM users) AND owner NOT IN (SELECT profile_id FROM sessions)').run();
  },60000);
  cleanup.unref();
  return { server, db, async close() { clearInterval(cleanup); presence.close(); server.closeIdleConnections(); await new Promise(r=>server.close(r)); db.close(); } };
}
