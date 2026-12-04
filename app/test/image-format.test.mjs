import test from 'node:test';import assert from 'node:assert/strict';
import {imageMediaType}from'../src/scores/imageFormat.ts';
const b64=bytes=>Buffer.from(bytes,'latin1').toString('base64');
test('picker output is identified from its bytes rather than a stale HEIC or PNG filename',()=>{
 assert.equal(imageMediaType(b64('\xff\xd8\xff\xe0JPEGdata')),'image/jpeg');
 assert.equal(imageMediaType(b64('\x89PNG\r\n\x1a\nPNGdata')),'image/png');
 assert.equal(imageMediaType(b64('RIFF\x00\x00\x00\x00WEBP')),'image/webp');
 assert.equal(imageMediaType(b64('GIF89a123456')),'image/gif');
 assert.equal(imageMediaType(b64('\x00\x00\x00\x18ftypheic')),null);
 assert.equal(imageMediaType('not base64!'),null);
});
