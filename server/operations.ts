import type {Express} from 'express';
import type Database from 'better-sqlite3';
import {remoteBackupConfigured} from './remoteBackup';
import {isModerator} from './moderation';
import {initJobs} from './jobs';
import {mutation} from './mutations';
export function installOperations(app:Express,db:Database.Database){
  initJobs(db);
  app.get('/api/operations',(_req,res)=>{
    if(!isModerator(res.locals.user)){res.status(403).json({error:'İşletim yetkiniz yok.'});return;}
    const now=Date.now();
    const jobs=(db.prepare('SELECT * FROM background_jobs ORDER BY name').all() as any[]).map(({owner,...j})=>({...j,overdue:j.next_run<now-120000&&j.lease_until<now}));
    const mail=db.prepare('SELECT status,COUNT(*) AS count,MIN(created_at) AS oldest FROM mail_outbox GROUP BY status').all();
    const errors=db.prepare('SELECT COUNT(*) AS count,MAX(created_at) AS latest FROM error_events WHERE created_at>?').all(now-86400000);
    const alerts=jobs.filter(j=>j.overdue||j.last_error).map(j=>`job:${j.name}`);
    if(db.prepare("SELECT 1 FROM mail_outbox WHERE status='failed' OR (status='pending' AND created_at<?) LIMIT 1").get(now-3600000))alerts.push('mail:delivery');
    res.json({remoteBackupConfigured:remoteBackupConfigured(),status:alerts.length?'attention':'ok',alerts,jobs,mail,errors,uptimeSeconds:Math.floor(process.uptime())});
  });
  app.post('/api/operations/mail/:id/retry',mutation(db,(req,res)=>{
    if(!isModerator(res.locals.user)){res.status(403).json({error:'İşletim yetkiniz yok.'});return;}
    const now=Date.now();
    const result=db.prepare("UPDATE mail_outbox SET status='pending',attempts=0,next_attempt=0 WHERE id=? AND status='failed' AND created_at>?").run(req.params.id,now-3600000);
    if(!result.changes){res.status(409).json({error:'Yeniden gönderilebilir güncel bir e-posta yok. Kullanıcı yeni bağlantı istemeli.'});return;}
    db.prepare("UPDATE background_jobs SET next_run=? WHERE name='account-mail'").run(now);
    res.json({success:true});
  }));
}
