import {readFile,writeFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));const app=JSON.parse(await readFile(join(root,'package.json'),'utf8'));const credits=[];
for(const name of Object.keys(app.dependencies)){
 const dir=join(root,'node_modules',name);let pkg;try{pkg=JSON.parse(await readFile(join(dir,'package.json'),'utf8'));}catch{continue;}
 const names=await readdir(dir);const files=names.filter(n=>/^(licen[cs]e|copying|notice)(\.|$)/i.test(n));let text='';
 for(const file of files){try{text+='\n'+await readFile(join(dir,file),'utf8');}catch{}}
 credits.push({name,version:pkg.version,license:typeof pkg.license==='string'?pkg.license:'See package notice',source:typeof pkg.repository==='string'?pkg.repository:pkg.repository?.url??pkg.homepage??'',text:text.trim()||'Consult the package source for the complete license terms.'});
}
credits.push({name:'MediaPipe Tasks Vision and Hand Landmarker',version:'0.10.32 / model v1',license:'Apache-2.0',source:'https://github.com/google-ai-edge/mediapipe',text:await readFile(join(root,'assets/vision/LICENSE.txt'),'utf8')});
credits.push({name:'Componentry adaptations — Harsh Jadhav',version:'adapted React Native components',license:'MIT',source:'https://github.com/harshjdhv/componentry',text:await readFile(join(root,'assets/licenses/componentry-MIT.txt'),'utf8')});
credits.push({name:'OpenScore Lieder Corpus',version:'song catalog source',license:'CC0-1.0',source:'https://github.com/OpenScore/Lieder',text:'Melody lines of art songs in the song catalog are taken from the OpenScore Lieder Corpus, which its editors released under CC0 1.0 Universal (public domain dedication). Excerpted and transposed for clarinet.'});
credits.push({name:'Open Hymnal Project',version:'song catalog source',license:'Public domain',source:'http://openhymnal.org',text:'Hymn tunes in the song catalog are taken from the Open Hymnal Project. Only tunes marked public domain are included. Soprano line only, transposed for clarinet.'});
credits.push({name:'Material Design Icons (song cover pictures)',version:JSON.parse(await readFile(join(root,'node_modules/@mdi/js/package.json'),'utf8')).version,license:'Pictogrammers Free License (Apache-2.0)',source:'https://pictogrammers.com/library/mdi/',text:await readFile(join(root,'node_modules/@mdi/js/LICENSE'),'utf8')});
for(const [name,path]of [['Figtree','node_modules/@expo-google-fonts/figtree/OFL.txt'],['Bricolage Grotesque','node_modules/@expo-google-fonts/bricolage-grotesque/OFL.txt']]){
 try{credits.push({name,version:'bundled font',license:'SIL Open Font License 1.1',source:'https://fonts.google.com/',text:await readFile(join(root,path),'utf8')});}catch{}
}
await writeFile(join(root,'src/generated/credits.ts'),'// Generated from installed public package notices.\nexport const OPEN_SOURCE_NOTICES='+JSON.stringify(credits,null,2)+' as const;\n');
console.log(`Prepared ${credits.length} package and asset notices.`);
