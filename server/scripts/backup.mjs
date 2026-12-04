import { DatabaseSync, backup } from 'node:sqlite';
import { mkdir, readdir, unlink, stat, chmod } from 'node:fs/promises';
import { resolve } from 'node:path';

const source=process.env.DB_PATH??'./data/claribuddy.sqlite';
const directory=process.env.BACKUP_DIR??'/backups';
await mkdir(directory,{recursive:true,mode:0o700});
const file=resolve(directory,`claribuddy-${new Date().toISOString().replace(/[:.]/g,'-')}.sqlite`);
const db=new DatabaseSync(source,{readOnly:true});
try{await backup(db,file);}finally{db.close();}
await chmod(file,0o600);
// Daily backups expire within 30 days; no source upload files are backed up.
for(const name of await readdir(directory)){
  if(!/^claribuddy-.*\.sqlite$/.test(name))continue;
  const path=resolve(directory,name);const info=await stat(path);
  if(info.mtimeMs<Date.now()-30*86400000)await unlink(path);
}
console.log('Database backup completed. Keep copies encrypted and verify restore regularly.');
