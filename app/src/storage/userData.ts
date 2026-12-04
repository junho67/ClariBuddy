import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { loadLocalState } from './localStore';
import { loadCalibration } from '../vision/calibrationStore';
import { loadSession, request } from '../online/client';
const PREFIX='claribuddy-data-';
export async function clearExportFiles(){
  if(Platform.OS==='web')return;
  for(const entry of Paths.cache.list())if(entry instanceof File&&entry.name.startsWith(PREFIX)&&entry.name.endsWith('.json'))entry.delete();
}
export async function exportUserData(){
  const session=await loadSession();
  const cloud=session?.kind==='account'?await request('/api/account/export'):null;
  const value={format:'claribuddy-personal-data-v1',exportedAt:new Date().toISOString(),localProgress:await loadLocalState(),cameraCalibration:await loadCalibration(),account:cloud};
  const text=JSON.stringify(value,null,2);const name=`${PREFIX}${Date.now()}.json`;
  if(Platform.OS==='web'){
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return;
  }
  if(!(await Sharing.isAvailableAsync()))throw Error('File sharing is unavailable on this device.');
  await clearExportFiles();const file=new File(Paths.cache,name);file.create();file.write(text);
  await Sharing.shareAsync(file.uri,{mimeType:'application/json',UTI:'public.json',dialogTitle:'Export your ClariBuddy data'});
}
