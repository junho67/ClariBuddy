import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
const db=new DatabaseSync(process.env.DB_PATH??'./data/claribuddy.sqlite');
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
const [command,id,file]=process.argv.slice(2);
try{
  if(command==='summary'){
    const pending=db.prepare("SELECT count(*) AS pending, min(created_at) AS oldest FROM support_tickets WHERE status='open'").get();
    console.log(JSON.stringify({pending:pending.pending,over24Hours:!!pending.oldest&&Date.now()-pending.oldest>86400000}));
  }else if(command==='reports')console.log(JSON.stringify(db.prepare('SELECT id,target,reason,created_at,reviewed FROM reports ORDER BY created_at DESC LIMIT 100').all(),null,2));
  else if(command==='tickets')console.log(JSON.stringify(db.prepare('SELECT id,category,status,created_at FROM support_tickets ORDER BY created_at DESC LIMIT 100').all(),null,2));
  else if(command==='ticket'&&id)console.log(JSON.stringify(db.prepare('SELECT id,category,message,response,status,created_at FROM support_tickets WHERE id=?').get(id),null,2));
  else if(command==='respond'&&id&&file){
    const response=readFileSync(file,'utf8').trim();if(!response||response.length>2000)throw Error('Reply must contain 1–2000 characters.');
    const result=db.prepare("UPDATE support_tickets SET response=?,status='resolved',updated_at=? WHERE id=?").run(response,Date.now(),id);
    if(!result.changes)throw Error('Ticket not found.');console.log('Reply saved for the user to read in the app.');
  }else if(command==='review'&&id){db.prepare('UPDATE reports SET reviewed=1 WHERE id=?').run(id);console.log('Report marked reviewed.');}
  else if(command==='ban'&&id){
    db.exec('BEGIN IMMEDIATE');
    db.prepare('INSERT OR REPLACE INTO identity_bans(id,created_at) VALUES (?,?)').run(id,Date.now());
    db.prepare('UPDATE users SET banned=1 WHERE id=?').run(id);
    db.prepare('DELETE FROM sessions WHERE profile_id=?').run(id);
    db.exec('COMMIT');console.log('Identity suspended. Existing connections expire at the next heartbeat.');
  }else throw Error('Usage: moderate -- summary | reports | tickets | ticket <id> | respond <id> <reply-file> | review <report-id> | ban <target-id>');
}finally{db.close();}
