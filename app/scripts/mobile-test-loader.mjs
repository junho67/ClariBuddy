// Node adapters for storage/lifecycle only. They do not claim to test native APIs.
import { registerHooks } from 'node:module';
const modules={
  '../storage/userData': `export const clearExportFiles=async()=>{};`,
  '../notifications/reminders': `export const disableReminders=async()=>{};`,
  'react': `export const useEffect=()=>{};export const useState=v=>[v,()=>{}];`,
  'react-native': `export const Platform={OS:'ios'};export const callbacks=[];export const AppState={currentState:'active',addEventListener:(name,fn)=>{callbacks.push(fn);return{remove(){}}}};`,
  'expo-secure-store': `const data=new Map();export const WHEN_UNLOCKED_THIS_DEVICE_ONLY='device';export const getItemAsync=async k=>data.get(k)??null;export const setItemAsync=async(k,v)=>{data.set(k,v)};export const deleteItemAsync=async k=>{data.delete(k)};`,
  '@react-native-async-storage/async-storage': `const data=new Map();export default {getItem:async k=>data.get(k)??null,setItem:async(k,v)=>{data.set(k,v)},removeItem:async k=>{data.delete(k)},getAllKeys:async()=>[...data.keys()],multiRemove:async keys=>{keys.forEach(k=>data.delete(k))}};`,
};
registerHooks({resolve(specifier,context,next){
  if(specifier in modules)return{url:'data:text/javascript,'+encodeURIComponent(modules[specifier]),shortCircuit:true};
  try{return next(specifier,context);}catch(error){
    if(specifier.startsWith('.'))for(const extension of ['.ts','.tsx'])try{return next(specifier+extension,context);}catch{}
    throw error;
  }
}});
