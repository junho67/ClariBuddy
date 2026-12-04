// Teacher's view of 1:1 lesson bookings.
//   npm run lessons -- list              upcoming bookings
//   npm run lessons -- confirm <id>      confirm a request
//   npm run lessons -- reject <id>       turn a request down
//   npm run lessons -- complete <id>     mark a lesson as taught
//   npm run lessons -- cancel <id>       cancel one
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.env.DB_PATH ?? './data/claribuddy.sqlite');
db.exec('PRAGMA busy_timeout=5000;');
const [command, id] = process.argv.slice(2);
try {
  if (command === 'list') {
    const rows = db.prepare("SELECT id,starts_at,minutes,focus,format,school,note,contact,status FROM lesson_bookings WHERE starts_at>? ORDER BY starts_at").all(Date.now() - 3600000);
    if (!rows.length) console.log('No upcoming lessons.');
    for (const r of rows) console.log(`${new Date(r.starts_at).toISOString().slice(0, 16).replace('T', ' ')} UTC  ${String(r.minutes).padStart(2)} min  ${(r.format === 'in-person' ? 'in person' : 'video').padEnd(9)}  ${r.status.padEnd(9)}  ${r.focus.padEnd(7)}  ${r.id}\n    reach at: ${r.contact || '(none given)'}${r.school ? `  ·  free, school code: ${r.school}` : ''}${r.note ? `\n    “${r.note}”` : ''}`);
  } else if (['confirm', 'reject', 'complete', 'cancel'].includes(command) && id) {
    const status = { confirm: 'confirmed', reject: 'rejected', complete: 'completed', cancel: 'cancelled' }[command];
    const result = db.prepare('UPDATE lesson_bookings SET status=?,updated_at=? WHERE id=?').run(status, Date.now(), id);
    if (!result.changes) throw Error('Booking not found.');
    console.log(`Booking ${status}. The learner sees it the next time they open the app.`);
  } else throw Error('Usage: lessons -- list | confirm <id> | reject <id> | complete <id> | cancel <id>');
} finally {
  db.close();
}
