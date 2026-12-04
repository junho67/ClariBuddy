import { randomUUID } from 'node:crypto';
import { digest, usernameOf, validUsername, validPassword, hashPassword, checkPassword, newSession, recoveryCode, recoveryMatches } from './auth.mjs';
import { POLICY_VERSION } from './legal.mjs';
import { isAdminAccount } from './tutoring.mjs';

export async function handleAccountAuth({req,res,pathname,session,db,config,bodyOf,json,fail,rate,ip,dummy,presence}) {
  rate(`auth:${ip}`,30,900000);
  if(req.method==='POST'&&pathname==='/api/auth/guest')return json(res,201,newSession(db));
  if(req.method==='GET'&&pathname==='/api/auth/me'){
    if(!session)fail(401,'Please log in again.');
    return json(res,200,{kind:session.user_id?'account':'guest',username:session.username,profileId:session.profile_id,expiresAt:session.expires_at,backupEnabled:!!session.backup_enabled,admin:!!session.user_id&&isAdminAccount(config,session.username)});
  }
  if(req.method==='POST'&&pathname==='/api/auth/logout'){
    if(session){db.prepare('DELETE FROM sessions WHERE hash=?').run(session.hash);presence.disconnect(session.profile_id);}
    return json(res,200,{ok:true});
  }
  if(['/api/auth/forgot-password','/api/auth/resend-verification','/api/auth/verify','/api/auth/reset-password'].includes(pathname))fail(410,'Email sign-in has been replaced. Use your account ID and recovery key.');
  if(!config.accountsEnabled)fail(503,'Accounts are unavailable. You can practice as a guest.');
  if(req.method!=='POST')fail(405,'Use POST for this action.');
  const body=await bodyOf(req,8192);const username=usernameOf(body.username);
  if(pathname==='/api/auth/signup'){
    if(!validUsername(username)||!validPassword(body.password))fail(400,'Use an account ID of 3–32 letters, numbers or underscores starting with a letter, and a password of at least 10 characters.');
    if(body.termsVersion!==POLICY_VERSION||body.backupConsentVersion!==POLICY_VERSION)fail(400,'Agree to the terms, privacy policy and cloud backup before creating an account.');
    rate(`signup:${ip}`,5);
    const password=await hashPassword(body.password);const recovery=recoveryCode();
    const user={id:randomUUID(),username,backup_enabled:1};const now=Date.now();
    db.exec('BEGIN IMMEDIATE');
    try{
      // The legacy email column remains solely as an internal unique login key;
      // new accounts do not request, generate or send email addresses.
      const added=db.prepare(`INSERT OR IGNORE INTO users(id,email,password,verified,created_at,username,recovery_hash,terms_version,terms_accepted_at,backup_enabled) VALUES (?,?,?,1,?,?,?,?,?,1)`).run(user.id,username,password,now,username,digest(recovery),POLICY_VERSION,now);
      if(!added.changes)fail(409,'That account ID is already taken. Choose another.');
      db.prepare('INSERT INTO consents VALUES (?,?,?,?)').run(user.id,'cloud-backup',POLICY_VERSION,now);
      if(session&&!session.user_id){
        db.prepare('UPDATE support_tickets SET owner=? WHERE owner=?').run(user.id,session.profile_id);
        db.prepare('UPDATE reports SET owner=? WHERE owner=?').run(user.id,session.profile_id);
        db.prepare('UPDATE reports SET target=? WHERE target=?').run(user.id,session.profile_id);
        db.prepare('INSERT OR IGNORE INTO blocks(owner,target) SELECT CASE WHEN owner=? THEN ? ELSE owner END, CASE WHEN target=? THEN ? ELSE target END FROM blocks WHERE owner=? OR target=?').run(session.profile_id,user.id,session.profile_id,user.id,session.profile_id,session.profile_id);
        db.prepare('DELETE FROM blocks WHERE owner=? OR target=?').run(session.profile_id,session.profile_id);
        db.prepare('DELETE FROM sessions WHERE profile_id=?').run(session.profile_id);
      }
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    if(session&&!session.user_id)presence.disconnect(session.profile_id);
    return json(res,201,{...newSession(db,user),recoveryCode:recovery});
  }
  if(pathname==='/api/auth/login'){
    rate(`login:${digest(username)}`,10,900000);
    const user=validUsername(username)?db.prepare('SELECT * FROM users WHERE username=?').get(username):null;
    const matches=await checkPassword(body.password,user?.password??dummy);
    if(!user||!matches||!user.verified)fail(401,'The account ID and password do not match.');
    // The teacher's admin account: the app opens the lesson admin for it.
    return json(res,200,{...newSession(db,user),admin:isAdminAccount(config,user.username)});
  }
  if(pathname==='/api/auth/recover'){
    rate(`recover-ip:${ip}`,5,3600000);rate(`recover:${digest(username)}`,5,3600000);
    if(!validPassword(body.newPassword))fail(400,'Use a new password of at least 10 characters.');
    const user=validUsername(username)?db.prepare('SELECT * FROM users WHERE username=?').get(username):null;
    if(!user||!recoveryMatches(body.recoveryCode,user.recovery_hash))fail(401,'The account ID or recovery key is incorrect.');
    const password=await hashPassword(body.newPassword);const recovery=recoveryCode();
    db.exec('BEGIN IMMEDIATE');
    try{
      const updated=db.prepare('UPDATE users SET password=?,recovery_hash=? WHERE id=? AND recovery_hash=?').run(password,digest(recovery),user.id,user.recovery_hash);
      if(!updated.changes)fail(401,'This recovery key was already used.');
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    presence.disconnect(user.id);
    return json(res,200,{ok:true,recoveryCode:recovery});
  }
  fail(404,'Not found.');
}
