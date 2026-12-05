import type {Express,Response} from 'express';
import type Database from 'better-sqlite3';

export function installRealtime(app:Express,db:Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS realtime_versions(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,version INTEGER NOT NULL)`);
  const bump=(select:string)=>`INSERT INTO realtime_versions(user_id,version) ${select} ON CONFLICT(user_id) DO UPDATE SET version=version+1;`;
  // Trigger writes share the business transaction: rollbacks never emit a change.
  db.exec(`CREATE TRIGGER IF NOT EXISTS realtime_squads AFTER UPDATE ON squads WHEN NEW.revision!=OLD.revision BEGIN
    ${bump('SELECT user_id,1 FROM squad_members WHERE squad_id=NEW.id')} END;
    CREATE TRIGGER IF NOT EXISTS realtime_messages AFTER INSERT ON direct_messages BEGIN
    ${bump('SELECT NEW.sender_id,1 WHERE true')} ${bump('SELECT NEW.recipient_id,1 WHERE true')} END;
    CREATE TRIGGER IF NOT EXISTS realtime_notifications AFTER INSERT ON notifications BEGIN
    ${bump('SELECT NEW.user_id,1 WHERE true')} END;`);
  for(const operation of ['INSERT','DELETE'] as const){const ref=operation==='INSERT'?'NEW':'OLD';db.exec(`CREATE TRIGGER IF NOT EXISTS realtime_members_${operation} AFTER ${operation} ON squad_members BEGIN
    ${bump(`SELECT user_id,1 FROM squad_members WHERE squad_id=${ref}.squad_id`)}
    ${bump(`SELECT ${ref}.user_id,1 WHERE true`)} END;`);}
  for(const operation of ['INSERT','UPDATE','DELETE'] as const){const ref=operation==='DELETE'?'OLD':'NEW';db.exec(`CREATE TRIGGER IF NOT EXISTS realtime_threads_${operation} AFTER ${operation} ON message_threads BEGIN
    ${bump(`SELECT ${ref}.user_low,1 WHERE true`)} ${bump(`SELECT ${ref}.user_high,1 WHERE true`)} END;`);}
  for(const table of ['friendships','user_blocks'] as const){
    const left=table==='friendships'?'user_low':'user_id',right=table==='friendships'?'user_high':'blocked_id';
    for(const operation of ['INSERT','UPDATE','DELETE'] as const){const ref=operation==='DELETE'?'OLD':'NEW';db.exec(`CREATE TRIGGER IF NOT EXISTS realtime_${table}_${operation} AFTER ${operation} ON ${table} BEGIN
      ${bump(`SELECT ${ref}.${left},1 WHERE true`)} ${bump(`SELECT ${ref}.${right},1 WHERE true`)} END;`);}
  }
  const clients=new Set<{res:Response;user:number;session:string;version:number;heartbeat:number}>();
  const version=db.prepare('SELECT version FROM realtime_versions WHERE user_id=?');
  app.get('/api/live',(req,res)=>{
    const user=res.locals.user.id;
    if([...clients].filter(c=>c.user===user).length>=8){res.status(429).json({error:'Çok fazla açık bağlantı.'});return;}
    res.setHeader('Content-Type','text/event-stream');res.setHeader('Cache-Control','no-cache, no-transform');res.setHeader('X-Accel-Buffering','no');res.flushHeaders();
    const client={res,user,session:res.locals.sessionHash,version:(version.get(user) as any)?.version||0,heartbeat:Date.now()};
    // Reconnect always reloads authorized snapshots; no message content travels here.
    res.write('retry: 1500\nevent: refresh\ndata: {}\n\n');clients.add(client);
    req.on('close',()=>clients.delete(client));
  });
  const session=db.prepare('SELECT 1 FROM sessions WHERE token_hash=? AND user_id=? AND expires>?');
  const timer=setInterval(()=>{
    for(const c of clients){
      if(!session.get(c.session,c.user,Date.now())){c.res.write('event: expired\ndata: {}\n\n');c.res.end();clients.delete(c);continue;}
      const next=(version.get(c.user) as any)?.version||0;
      if(c.res.writableLength>65536){c.res.end();clients.delete(c);continue;}
      if(next!==c.version){c.version=next;c.res.write('event: refresh\ndata: {}\n\n');}
      if(Date.now()-c.heartbeat>=15000){c.res.write(': heartbeat\n\n');c.heartbeat=Date.now();}
    }
  },250);timer.unref();
  return ()=>{clearInterval(timer);for(const c of clients)c.res.end();clients.clear();};
}
