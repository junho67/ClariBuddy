import {useSyncExternalStore} from 'react';
type Kind='microphone'|'camera';
const owners={microphone:new Set<symbol>(),camera:new Set<symbol>()};
const listeners=new Set<()=>void>();let snapshot={microphone:false,camera:false};
export function setCapture(kind:Kind,owner:symbol,enabled:boolean){
 if(enabled)owners[kind].add(owner);else owners[kind].delete(owner);
 const next={microphone:owners.microphone.size>0,camera:owners.camera.size>0};
 if(next.microphone!==snapshot.microphone||next.camera!==snapshot.camera){snapshot=next;listeners.forEach(fn=>fn());}
}
const subscribe=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export function useCaptureState(){return useSyncExternalStore(subscribe,()=>snapshot,()=>snapshot);}
