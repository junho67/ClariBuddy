import { randomUUID } from 'node:crypto';
import { checkPassword, hashPassword, digest, validPassword, recoveryCode } from './auth.mjs';
import { POLICY_VERSION } from './legal.mjs';
import { eraseSchool } from './schools.mjs';

export function eraseIdentity(db,id,account=false){
  db.exec('BEGIN IMMEDIATE');
  try{
    db.prepare('DELETE FROM blocks WHERE owner=? OR target=?').run(id,id);
    db.prepare('DELETE FROM reports WHERE owner=? OR target=?').run(id,id);
    db.prepare('DELETE FROM support_tickets WHERE owner=?').run(id);
    // Lesson bookings carry a free-text note, so they go with the identity too.
    if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='lesson_bookings'").get())db.prepare('DELETE FROM lesson_bookings WHERE owner=?').run(id);
    if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='school_passes'").get())eraseSchool(db,id);
    db.prepare('DELETE FROM identity_bans WHERE id=?').run(id);
    db.prepare('DELETE FROM sessions WHERE profile_id=?').run(id);
    db.prepare('DELETE FROM limits WHERE key IN (?,?,?)').run(`reader:${id}`,`reports:${id}`,`support:${id}`);
    if(account)db.prepare('DELETE FROM users WHERE id=?').run(id);
    db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
}

export async function handlePrivacy({req,res,pathname,session,db,bodyOf,json,fail,rate,ip,presence}){
  const reply=(status,body)=>{json(res,status,body);return true;};
  const userId=session.user_id;
  if(pathname==='/api/support'){
    if(req.method==='GET')return reply(200,{tickets:db.prepare('SELECT id,category,message,response,status,created_at,updated_at FROM support_tickets WHERE owner=? ORDER BY created_at DESC LIMIT 50').all(session.profile_id)});
    if(req.method==='POST'){
      rate(`support:${session.profile_id}`,3,86400000);rate(`support-ip:${ip}`,6,86400000);
      const body=await bodyOf(req,16000);
      const message=typeof body.message==='string'?body.message.trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,''):'';
      if(!['bug','privacy','safety','account'].includes(body.category)||message.length<10||message.length>2000||body.privacyVersion!==POLICY_VERSION)fail(400,'Choose a category, enter 10–2000 characters and agree to send your message to support.');
      const id=randomUUID();const now=Date.now();
      db.prepare('INSERT INTO support_tickets(id,owner,category,message,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(id,session.profile_id,body.category,message,now,now);
      return reply(201,{id,status:'open'});
    }
  }
  if(req.method==='DELETE'&&pathname==='/api/identity'){
    if(userId)fail(400,'Use Delete account to remove a signed-in account.');
    eraseIdentity(db,session.profile_id);presence.disconnect(session.profile_id);
    return reply(200,{ok:true});
  }
  if(!pathname.startsWith('/api/account/'))return false;
  if(!userId)fail(403,'Log in to manage your account.');
  if(req.method==='GET'&&pathname==='/api/account/export'){
    const account=db.prepare('SELECT username,created_at,terms_version,backup_enabled FROM users WHERE id=?').get(userId);
    const progress=db.prepare('SELECT state,updated_at FROM progress WHERE user_id=?').get(userId);
    return reply(200,{format:'claribuddy-account-v1',exportedAt:new Date().toISOString(),account,progress:progress?JSON.parse(progress.state):null,
      consents:db.prepare('SELECT kind,version,accepted_at FROM consents WHERE user_id=?').all(userId),
      blocks:db.prepare('SELECT target FROM blocks WHERE owner=?').all(userId),
      reports:db.prepare('SELECT id,target,reason,created_at,reviewed FROM reports WHERE owner=?').all(userId),
      support:db.prepare('SELECT id,category,message,response,status,created_at,updated_at FROM support_tickets WHERE owner=?').all(userId),
      lessons:db.prepare('SELECT id,starts_at,minutes,focus,format,school,note,contact,status,created_at FROM lesson_bookings WHERE owner=?').all(session.profile_id),
      school:db.prepare('SELECT school,domain,verified_at,expires_at FROM school_passes WHERE owner=?').all(session.profile_id)});
  }
  if(req.method==='PUT'&&pathname==='/api/account/backup-consent'){
    const b=await bodyOf(req,8192);
    if(b.enabled&&(session.banned||session.identity_banned))fail(403,'This identity is restricted.');
    if(typeof b.enabled!=='boolean'||(b.enabled&&b.version!==POLICY_VERSION))fail(400,'Agree to the current cloud backup notice.');
    db.exec('BEGIN IMMEDIATE');
    try{
      db.prepare('UPDATE users SET backup_enabled=? WHERE id=?').run(b.enabled?1:0,userId);
      if(b.enabled)db.prepare('INSERT INTO consents VALUES (?,?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET version=excluded.version,accepted_at=excluded.accepted_at').run(userId,'cloud-backup',POLICY_VERSION,Date.now());
      else db.prepare('DELETE FROM consents WHERE user_id=? AND kind=?').run(userId,'cloud-backup');
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    return reply(200,{backupEnabled:b.enabled});
  }
  if(req.method==='POST'&&['/api/account/recovery-key','/api/account/password','/api/account/revoke-sessions'].includes(pathname)){
    rate(`credentials:${userId}`,5,3600000);
    const b=await bodyOf(req,8192);const user=db.prepare('SELECT * FROM users WHERE id=?').get(userId);
    if(!user||!(await checkPassword(b.password,user.password)))fail(401,'Enter your current password.');
    if(pathname==='/api/account/recovery-key'){
      const key=recoveryCode();db.prepare('UPDATE users SET recovery_hash=? WHERE id=?').run(digest(key),userId);
      return reply(200,{recoveryCode:key});
    }
    if(pathname==='/api/account/password'){
      if(!validPassword(b.newPassword))fail(400,'Use a new password of at least 10 characters.');
      const password=await hashPassword(b.newPassword);
      const updated=db.prepare('UPDATE users SET password=? WHERE id=? AND password=?').run(password,userId,user.password);
      if(!updated.changes)fail(409,'Your password changed. Log in again.');
    }
    db.prepare('DELETE FROM sessions WHERE user_id=? AND hash<>?').run(userId,session.hash);presence.disconnect(userId);
    return reply(200,{ok:true});
  }
  return false;
}
