import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const target = new URL('../public/vision/hand_landmarker.task',import.meta.url);
const response = await fetch('https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',{signal:AbortSignal.timeout(60000)});
if(!response.ok)throw Error('Hand-tracking model download failed');
const bytes=Buffer.from(await response.arrayBuffer());
const hash=createHash('sha256').update(bytes).digest('hex');
// Pinned model v1. The first installation is checked against a committed digest.
const expected='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
if(hash!==expected)throw Error('Unexpected hand-tracking model checksum');
await mkdir(new URL('../public/vision/',import.meta.url),{recursive:true});
await writeFile(target,bytes);
console.log(`Installed hand-tracking model (${bytes.length} bytes, SHA-256 ${hash})`);
