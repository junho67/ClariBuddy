import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { PlainText as Text, TextInput } from '../components/ui/Text';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import { RecoveryKeyNotice } from './AccountScreen';
import { deleteAccount, resolveBackup, useAccount, setBackupEnabled, deleteCloudBackup, rotateRecoveryKey, changePassword, revokeOtherSessions, eraseGuestAndDevice, eraseDeviceOnly } from '../online/account';
import { request } from '../online/client';
import { blockPlayer } from '../online/presence';
import { exportUserData } from '../storage/userData';
import { colors } from '../theme/theme';
export function AccountManageScreen({navigation}:NativeStackScreenProps<RootStackParamList,'AccountManage'>){
  const insets=useSafeAreaInsets();const account=useAccount();
  const[password,setPassword]=useState('');const[newPassword,setNewPassword]=useState('');const[confirmPassword,setConfirmPassword]=useState('');
  const[confirm,setConfirm]=useState<'delete'|'cloud'|'device'|'guest'|'enable'|null>(null);
  const[backupChoice,setBackupChoice]=useState<'cloud'|'device'|null>(null);const[newKey,setNewKey]=useState<string|null>(null);
  const[busy,setBusy]=useState(false);const[note,setNote]=useState('');const[blocks,setBlocks]=useState<string[]>([]);
  const refresh=()=>request<{targets:string[]}>('/api/room/blocks').then(r=>setBlocks(r.targets));
  useEffect(()=>{void refresh().catch(()=>{});},[]);
  const act=async(fn:()=>Promise<void>,success:string)=>{setBusy(true);setNote('');try{await fn();setNote(success);}catch(e){setNote(e instanceof Error?e.message:'Please try again.');}finally{setBusy(false);setPassword('');setNewPassword('');setConfirmPassword('');}};
  const reset=()=>navigation.reset({index:0,routes:[{name:'Onboarding'}]});
  return <ScrollView style={{backgroundColor:colors.bg}} contentContainerStyle={{padding:24,paddingTop:insets.top+16,paddingBottom:insets.bottom+32,gap:20}} keyboardShouldPersistTaps="handled">
    <ScreenHeader title="Account and data" onBack={newKey?undefined:()=>navigation.goBack()}/>
    {newKey?<RecoveryKeyNotice value={newKey} onDone={()=>setNewKey(null)}/>:<>
      <Text>{account.username??'Guest'} — {account.syncStatus}</Text>
      {account.restricted&&<Text>This identity is restricted. You can still export data, contact support and delete the account.</Text>}
      <Text>Data exports contain your practice records and camera calibration, plus account data when signed in. Passwords, recovery keys and session tokens are excluded. Choose where to save or share the file.</Text>
      <PrimaryButton label="Export my data" disabled={busy} onPress={()=>void act(exportUserData,'Export opened. Keep the file private.')} />
      {account.signedIn&&<>
        <Text style={{fontSize:20,fontWeight:'800'}}>Cloud backup</Text>
        <Text>Backup sends progress, settings and imported score notes, titles and filenames to our server in Sydney, Australia. Pausing stops uploads but keeps the existing cloud copy. Deleting the cloud copy also pauses uploads; device progress stays.</Text>
        <PrimaryButton label={account.backupEnabled?'Pause cloud uploads':'Enable cloud backup'} disabled={busy||(!account.backupEnabled&&account.restricted)} onPress={()=>account.backupEnabled?void act(()=>setBackupEnabled(false),'Cloud uploads paused. The existing cloud copy stays.'):setConfirm('enable')}/>
        <Pressable disabled={busy} onPress={()=>setConfirm('cloud')}><Text>Delete the cloud copy and stop uploads</Text></Pressable>
        <Text>If backups conflict, choose which copy to keep. This replaces the other copy.</Text>
        <Pressable disabled={busy} onPress={()=>setBackupChoice('cloud')}><Text>Use cloud progress on this device</Text></Pressable>
        <Pressable disabled={busy||!account.backupEnabled} onPress={()=>setBackupChoice('device')}><Text>Replace cloud backup with this device</Text></Pressable>
        {backupChoice&&<View style={{gap:12}}>
          <Text>{backupChoice==='cloud'?'Replace this device’s progress with the cloud copy?':'Replace the cloud copy with this device’s progress?'}</Text>
          <PrimaryButton disabled={busy} label="Confirm replacement" onPress={()=>void act(async()=>{await resolveBackup(backupChoice);setBackupChoice(null);},'Progress updated. Reopen Home to see it.')} />
          <Pressable disabled={busy} onPress={()=>setBackupChoice(null)}><Text>Cancel</Text></Pressable>
        </View>}
        <Text style={{fontSize:20,fontWeight:'800'}}>Account security</Text>
        <Text>Enter your current password to change credentials or end other sessions. No email is needed.</Text>
        <TextInput accessibilityLabel="Current password" placeholder="Current password" secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword} style={input}/>
        <TextInput accessibilityLabel="New password" placeholder="New password — at least 10 characters" secureTextEntry autoComplete="new-password" value={newPassword} onChangeText={setNewPassword} style={input}/>
        <TextInput accessibilityLabel="Confirm new password" placeholder="Confirm new password" secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} style={input}/>
        <PrimaryButton disabled={busy||!password||newPassword.length<10||newPassword!==confirmPassword} label="Change password and end other sessions" onPress={()=>void act(()=>changePassword(password,newPassword),'Password changed. Other sessions ended.')} />
        <Pressable disabled={busy||!password} onPress={()=>void act(async()=>{const result=await rotateRecoveryKey(password);setNewKey(result.recoveryCode);},'New recovery key generated. The old key no longer works.')}><Text>Replace my recovery key</Text></Pressable>
        <Pressable disabled={busy||!password} onPress={()=>void act(()=>revokeOtherSessions(password),'Other sessions ended.')}><Text>Sign out other devices</Text></Pressable>
        <Text>Delete account permanently removes the account, sessions, cloud progress, consent and associated support and room records, and clears this device’s progress and calibration. Backups expire within 30 days.</Text>
        <Pressable disabled={busy} onPress={()=>setConfirm('delete')}><Text style={{color:colors.danger}}>Delete account permanently</Text></Pressable>
      </>}
      <Text style={{fontSize:20,fontWeight:'800'}}>This device and guest data</Text>
      <Pressable disabled={busy} onPress={()=>setConfirm('device')}><Text>Erase only this device’s app data</Text></Pressable>
      {!account.signedIn&&<Pressable disabled={busy} onPress={()=>setConfirm('guest')}><Text>Delete guest server identity and erase device data</Text></Pressable>}
      {confirm&&<View style={{padding:18,gap:14,borderWidth:1,borderColor:colors.line}}>
        <Text>{confirm==='delete'?'This cannot be undone. Enter your current password above, then confirm permanent account deletion.':confirm==='cloud'?'Delete your cloud progress and stop uploads? Account and device progress stay. Backup files expire within 30 days.':confirm==='device'?'Erase progress, camera calibration, room preferences, cached exports and the login on this device? Server account and cloud data are not deleted.':confirm==='guest'?'Delete this guest identity, support requests and room records on the server and erase this device’s app data? This requires a connection.': 'Agree to upload this device’s progress, settings and imported score notes, titles and filenames to our server in Australia and replace the current cloud copy? You can pause or delete it later.'}</Text>
        <PrimaryButton label={confirm==='enable'?'Agree and enable backup':'Confirm deletion'} disabled={busy||(confirm==='delete'&&!password)} loading={busy} onPress={()=>void act(async()=>{
          const choice=confirm;setConfirm(null);
          if(choice==='delete'){await deleteAccount(password);reset();}
          else if(choice==='cloud')await deleteCloudBackup();
          else if(choice==='device'){await eraseDeviceOnly();reset();}
          else if(choice==='guest'){await eraseGuestAndDevice();reset();}
          else await setBackupEnabled(true);
        },'Data settings updated.')} />
        <Pressable disabled={busy} onPress={()=>setConfirm(null)}><Text>Cancel</Text></Pressable>
      </View>}
      <Text style={{fontSize:20,fontWeight:'800'}}>Blocked participants</Text>
      {!blocks.length&&<Text>No blocked participants on this identity.</Text>}
      {blocks.map((id,index)=><Pressable key={id} disabled={busy} onPress={()=>void act(async()=>{await blockPlayer(id,true);await refresh();},'Participant unblocked.')}><Text>Unblock participant {index+1}</Text></Pressable>)}
      <Pressable onPress={()=>navigation.navigate('Privacy')}><Text>Privacy, overseas processing and terms</Text></Pressable>
      <Pressable onPress={()=>navigation.navigate('Support')}><Text>Help and support</Text></Pressable>
      {!!note&&<Text accessibilityLiveRegion="polite">{note}</Text>}
    </>}
  </ScrollView>;
}
const input={color:colors.textHi,padding:16,borderColor:colors.line,borderWidth:1,minHeight:52};
