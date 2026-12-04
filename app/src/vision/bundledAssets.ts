import {Asset} from 'expo-asset';
import {File} from 'expo-file-system';
import {Platform} from 'react-native';
const resources={runtime:require('../../assets/vision/runtime.dat'),simdLoader:require('../../assets/vision/simd-loader.dat'),nosimdLoader:require('../../assets/vision/nosimd-loader.dat'),model:require('../../assets/vision/hand.task'),simdWasm:require('../../assets/vision/simd.wasm'),nosimdWasm:require('../../assets/vision/nosimd.wasm')};
async function read(name:keyof typeof resources,base64=false){
 const asset=Asset.fromModule(resources[name]);await asset.downloadAsync();const uri=asset.localUri??asset.uri;
 if(Platform.OS!=='web'){const file=new File(uri);return base64?file.base64():file.text();}
 const response=await fetch(uri);if(!response.ok)throw Error('Bundled camera resource could not be opened.');
 if(!base64)return response.text();const bytes=new Uint8Array(await response.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(binary);
}
export interface VisionBootAssets{runtime:string;simdLoader:string;nosimdLoader:string;model:string}
let boot:Promise<VisionBootAssets>|null=null;
export function loadVisionBootAssets(){
 if(!boot)boot=Promise.all([read('runtime'),read('simdLoader'),read('nosimdLoader'),read('model',true)]).then(([runtime,simdLoader,nosimdLoader,model])=>({runtime,simdLoader,nosimdLoader,model})).catch(e=>{boot=null;throw e;});
 return boot;
}
export function loadVisionWasm(simd:boolean){return read(simd?'simdWasm':'nosimdWasm',true);}
