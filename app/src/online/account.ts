import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_STATE, loadLocalState, replaceLocalState, setSaveListener, type LocalState } from '../storage/localStore';
import { ApiError, POLICY_VERSION, loadSession, onSessionChange, peekSession, request, saveSession, serverConfigured, type Session } from './client';

export let accountsEnabled = serverConfigured;
const META = 'claribuddy:sync:v2';
type Meta = { owner:string; version:number; dirty:boolean };
let meta:Meta|null=null;
let status='On this device';
const listeners=new Set<()=>void>();
const announce=()=>listeners.forEach(fn=>fn());
let queue:Promise<unknown>=Promise.resolve();
let timer:ReturnType<typeof setTimeout>|null=null;
const serial=<T,>(fn:()=>Promise<T>):Promise<T>=>{const next=queue.then(fn,fn);queue=next.catch(()=>{});return next;};
const setStatus=(s:string)=>{status=s;announce();};
const persist=async()=>{if(meta)await AsyncStorage.setItem(META,JSON.stringify(meta));else await AsyncStorage.removeItem(META);};
const isAccount=(s:Session|null):s is Session=>!!s&&(s.kind==='account'||!!s.username||!!s.email);

async function push(){
  const session=peekSession();
  if(!isAccount(session)||session.backupEnabled===false||!meta||meta.owner!==session.profileId||!meta.dirty)return;
  setStatus('Backing up…');
  try{
    const result=await request<{version:number}>('/api/progress',{method:'PUT',body:{state:await loadLocalState(),version:meta.version}});
    meta={...meta,version:result.version,dirty:false};await persist();setStatus('Backed up');
  }catch(e){
    if(e instanceof ApiError&&e.status===403){await saveSession({...session,backupEnabled:false});setStatus('Backup paused');}
    else setStatus(e instanceof ApiError&&e.status===409?'Backup conflict — open account settings':'Backup pending — check your connection');
    throw e;
  }
}
function schedule(){if(timer)clearTimeout(timer);timer=setTimeout(()=>{timer=null;void serial(push).catch(()=>{});},1500);}
let started:Promise<void>|null=null;
export function startAccountSync():Promise<void>{
  if(started)return started;
  started=(async()=>{
    const session=await loadSession();
    if(serverConfigured)void request<{accountsEnabled?:boolean}>('/api/config',{token:null,timeout:4000}).then(c=>{accountsEnabled=c.accountsEnabled!==false;announce();}).catch(()=>{});
    try{const raw=await AsyncStorage.getItem(META);meta=raw?JSON.parse(raw):null;}catch{meta=null;}
    if(isAccount(session)){
      if(!meta||meta.owner!==session.profileId)meta={owner:session.profileId,version:0,dirty:false};
      if(session.backupEnabled===false)setStatus('Backup paused');
      else try{
        if(meta.dirty)await serial(push);
        else{
          const remote=await request<{state:Partial<LocalState>|null;version:number;backupEnabled:boolean}>('/api/progress',{timeout:4500});
          await saveSession({...session,backupEnabled:remote.backupEnabled});
          if(remote.backupEnabled&&remote.state)await replaceLocalState(remote.state);
          meta.version=remote.version;await persist();setStatus(remote.backupEnabled?'Backed up':'Backup paused');
        }
      }catch{setStatus('Backup pending — open account settings');}
    }
    setSaveListener(()=>{void serial(async()=>{
      const s=peekSession();if(!isAccount(s))return;
      meta=meta?.owner===s.profileId?{...meta,dirty:true}:{owner:s.profileId,version:0,dirty:true};
      await persist();setStatus(s.backupEnabled===false?'Backup paused':'Backup pending');if(s.backupEnabled!==false)schedule();
    }).catch(()=>setStatus('Could not save backup status on this device'));});
    AppState.addEventListener('change',s=>{if(s==='active')void serial(push).catch(()=>{});});
  })();return started;
}
export function useAccount(){
  const[,update]=useState(0);
  useEffect(()=>{const refresh=()=>update(n=>n+1);listeners.add(refresh);const unsub=onSessionChange(refresh);return()=>{listeners.delete(refresh);unsub();};},[]);
  const s=peekSession();
  return{enabled:accountsEnabled,username:s?.username??s?.email??null,signedIn:isAccount(s),backupEnabled:isAccount(s)&&s.backupEnabled!==false,restricted:!!s?.restricted,admin:isAccount(s)&&!!s.admin,syncStatus:status};
}
export type AuthResult={ok:true;recoveryCode?:string}|{ok:false;error:string};
const message=(e:unknown)=>e instanceof Error?e.message:'Please try again.';
async function adoptSession(next:Session){
  const remote=await request<{state:Partial<LocalState>|null;version:number;backupEnabled:boolean}>('/api/progress',{token:next.token});
  const previous=peekSession();
  if(remote.state)await replaceLocalState(remote.state);
  await saveSession({...next,backupEnabled:remote.backupEnabled});
  meta={owner:next.profileId,version:remote.version,dirty:!remote.state};await persist();
  if(previous?.token&&previous.token!==next.token)void request('/api/auth/logout',{method:'POST',token:previous.token}).catch(()=>{});
  if(next.backupEnabled===false)setStatus('Backup paused');else if(meta.dirty)await push();else setStatus('Backed up');
}
export async function signUp(username:string,password:string):Promise<AuthResult>{return serial(async()=>{
  try{
    const previous=await loadSession();
    const {recoveryCode,...next}=await request<Session&{recoveryCode:string}>('/api/auth/signup',{method:'POST',token:previous?.kind==='guest'?previous.token:null,body:{username,password,termsVersion:POLICY_VERSION,backupConsentVersion:POLICY_VERSION}});
    // Recovery keys are returned to the screen once and never persisted in the session.
    try{await adoptSession(next);}catch{await saveSession(next);meta={owner:next.profileId,version:0,dirty:true};await persist();setStatus('Account created — backup pending');}
    return{ok:true,recoveryCode};
  }catch(e){return{ok:false,error:message(e)};}
});}
export async function signIn(username:string,password:string):Promise<AuthResult>{return serial(async()=>{
  try{const next=await request<Session>('/api/auth/login',{method:'POST',token:null,body:{username,password}});await adoptSession(next);return{ok:true};}
  catch(e){return{ok:false,error:message(e)};}
});}
export async function recoverAccount(username:string,recoveryCode:string,newPassword:string):Promise<AuthResult>{
  try{return await request<{ok:true;recoveryCode:string}>('/api/auth/recover',{method:'POST',token:null,body:{username,recoveryCode:recoveryCode.trim(),newPassword}});}
  catch(e){return{ok:false,error:message(e)};}
}
async function clearDevice(all=false){
  if(timer)clearTimeout(timer);timer=null;
  const {forgetPresence}=await import('./presence');await forgetPresence();
  await saveSession(null);meta=null;await persist();
  const kept=await loadLocalState();
  const keys=await AsyncStorage.getAllKeys();await AsyncStorage.multiRemove(keys.filter(k=>k.startsWith('claribuddy:')));
  await replaceLocalState(all?DEFAULT_STATE:{...DEFAULT_STATE,onboardingComplete:kept.onboardingComplete,level:kept.level,instrumentId:kept.instrumentId});
  const {clearCalibration}=await import('../vision/calibrationStore');await clearCalibration();
  const {disableReminders}=await import('../notifications/reminders');await disableReminders();
  const {clearExportFiles}=await import('../storage/userData');await clearExportFiles();
  await AsyncStorage.removeItem('claribuddy:sync-dirty');setStatus('On this device');
}
export async function signOut(){return serial(async()=>{await push();await request('/api/auth/logout',{method:'POST'});await clearDevice();});}
export async function deleteAccount(password:string){return serial(async()=>{await request('/api/account',{method:'DELETE',body:{password}});await clearDevice(true);});}
export async function eraseGuestAndDevice(){return serial(async()=>{
  const s=await loadSession();if(isAccount(s))throw Error('Use Delete account to remove account and device data.');
  if(s)await request('/api/identity',{method:'DELETE'});
  await clearDevice(true);
});}
export async function setBackupEnabled(enabled:boolean){return serial(async()=>{
  const s=peekSession();if(!isAccount(s))throw Error('Log in first.');
  await request('/api/account/backup-consent',{method:'PUT',body:{enabled,version:POLICY_VERSION}});
  await saveSession({...s,backupEnabled:enabled});
  if(enabled){
    const remote=await request<{version:number}>('/api/progress');meta={owner:s.profileId,version:remote.version,dirty:true};await persist();await push();
  }else setStatus('Backup paused');
});}
export async function deleteCloudBackup(){return serial(async()=>{
  const s=peekSession();if(!isAccount(s))throw Error('Log in first.');
  await request('/api/progress',{method:'DELETE'});await saveSession({...s,backupEnabled:false});
  meta={owner:s.profileId,version:0,dirty:false};await persist();setStatus('Backup paused — cloud copy deleted');
});}
export async function resolveBackup(choice:'cloud'|'device'){return serial(async()=>{
  const s=peekSession();if(!isAccount(s))throw Error('Log in first.');
  if(choice==='device'&&s.backupEnabled===false)throw Error('Enable cloud backup before uploading.');
  const remote=await request<{state:Partial<LocalState>|null;version:number}>('/api/progress');
  if(choice==='cloud'&&remote.state)await replaceLocalState(remote.state);
  meta={owner:s.profileId,version:remote.version,dirty:choice==='device'};await persist();
  if(meta.dirty)await push();else setStatus(s.backupEnabled===false?'Backup paused':'Backed up');
});}
export async function rotateRecoveryKey(password:string){return request<{recoveryCode:string}>('/api/account/recovery-key',{method:'POST',body:{password}});}
export async function changePassword(password:string,newPassword:string){await request('/api/account/password',{method:'POST',body:{password,newPassword}});}
export async function revokeOtherSessions(password:string){await request('/api/account/revoke-sessions',{method:'POST',body:{password}});}

export async function eraseDeviceOnly(){return serial(async()=>{const s=await loadSession();if(s)await request('/api/auth/logout',{method:'POST'}).catch(()=>{});await clearDevice(true);});}
