import {copyFile,mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const assets=new URL('../assets/vision/',import.meta.url);await mkdir(assets,{recursive:true});
const source=new URL('../../server/node_modules/@mediapipe/tasks-vision/',import.meta.url);
const items=[['vision_bundle.mjs','runtime.dat'],['wasm/vision_wasm_internal.js','simd-loader.dat'],['wasm/vision_wasm_nosimd_internal.js','nosimd-loader.dat'],['wasm/vision_wasm_internal.wasm','simd.wasm'],['wasm/vision_wasm_nosimd_internal.wasm','nosimd.wasm']];
const manifest={package:'@mediapipe/tasks-vision',version:'0.10.32',license:'Apache-2.0',files:[]};
for(const [from,to]of items){await copyFile(new URL(from,source),new URL(to,assets));}
await copyFile(new URL('../../server/public/vision/hand_landmarker.task',import.meta.url),new URL('hand.task',assets));
for(const name of [...items.map(([,to])=>to),'hand.task']){
 const bytes=await readFile(new URL(name,assets));const sha256=createHash('sha256').update(bytes).digest('hex');
 if(name==='hand.task'&&sha256!=='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1')throw Error('Unexpected hand model');
 manifest.files.push({name,bytes:bytes.length,sha256});
}
await writeFile(new URL('manifest.json',assets),JSON.stringify(manifest,null,2)+'\n');
await writeFile(new URL('NOTICE.txt',assets),'MediaPipe Tasks Vision 0.10.32 and Hand Landmarker model v1.\nCopyright The MediaPipe Authors. Licensed under the Apache License, Version 2.0.\nSource: https://github.com/google-ai-edge/mediapipe\nModel: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task\nThe original JavaScript notices are retained in the bundled files.\n');
console.log('Bundled vision code, WASM and model prepared with integrity manifest.');
