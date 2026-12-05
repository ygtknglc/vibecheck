import type { Express } from 'express';
import type Database from 'better-sqlite3';
export function installDiagnostics(app:Express,db:Database.Database){
  db.exec(`CREATE TABLE IF NOT EXISTS error_events(id INTEGER PRIMARY KEY,user_id INTEGER,message TEXT NOT NULL,created_at INTEGER NOT NULL);`);
  app.post('/api/client-errors',(req,res)=>{
    const message=req.body?.message;if(typeof message!=='string'||!message.trim()){res.status(400).json({error:'Geçersiz hata kaydı.'});return;}
    db.prepare('INSERT INTO error_events(user_id,message,created_at) VALUES (?,?,?)').run(res.locals.user.id,message.slice(0,500),Date.now());res.json({success:true});
  });
}
export function recordServerError(db:Database.Database,error:unknown,userId?:number){
  // No request bodies, cookies, tokens or external URLs are recorded.
  const message=error instanceof Error?error.name:'UnknownError';
  try{db.prepare('INSERT INTO error_events(user_id,message,created_at) VALUES (?,?,?)').run(userId||null,message,Date.now());}catch{}
  console.error(JSON.stringify({event:'server_error',type:message,time:new Date().toISOString()}));
}
