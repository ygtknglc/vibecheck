import {recurringJob} from './jobs';
import { migrate } from './migrations';
import { passwordHash, asyncRoute } from './passwords';
import {validUsername} from './identity';
import { isModerator } from "./moderation";
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Express } from 'express';
import type Database from 'better-sqlite3';
import { mutation } from './mutations';
const hash = (value:string) => createHash('sha256').update(value).digest('hex');
export function emailEnabled() {
  try { const origin = new URL(process.env.APP_URL || ''); return ['http:','https:'].includes(origin.protocol) && (process.env.MAIL_TRANSPORT==='outbox' || !!(process.env.MAIL_API_KEY && process.env.MAIL_FROM)); } catch { return false; }
}
export function initAccountTools(db:Database.Database) {
  const users = db.prepare('PRAGMA table_info(users)').all() as any[];
  if(!users.some(c=>c.name==='email_verified')) db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
  migrate(db,'20261019-account-deletion',()=>{if(!users.some(c=>c.name==='deleted_at'))db.exec('ALTER TABLE users ADD COLUMN deleted_at INTEGER');});
  const sessions = db.prepare('PRAGMA table_info(sessions)').all() as any[];
  for(const [name,sql] of [['created_at','INTEGER NOT NULL DEFAULT 0'],['last_seen','INTEGER NOT NULL DEFAULT 0'],['agent',"TEXT NOT NULL DEFAULT ''"]]) if(!sessions.some(c=>c.name===name)) db.exec(`ALTER TABLE sessions ADD COLUMN ${name} ${sql}`);
  db.exec(`CREATE TABLE IF NOT EXISTS account_tokens(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL,expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS mail_outbox(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),recipient TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',attempts INTEGER NOT NULL DEFAULT 0,next_attempt INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);`);
  db.prepare("UPDATE mail_outbox SET status='failed' WHERE status='pending' AND attempts>=6").run();
  if(!(db.prepare('PRAGMA table_info(mail_outbox)').all() as {name:string}[]).some(c=>c.name==='delivery_id'))db.exec('ALTER TABLE mail_outbox ADD COLUMN delivery_id TEXT');
  for(const row of db.prepare('SELECT id FROM mail_outbox WHERE delivery_id IS NULL').all() as {id:number}[])db.prepare('UPDATE mail_outbox SET delivery_id=? WHERE id=?').run(randomUUID(),row.id);
}
export function queueAccountMail(db:Database.Database,user:any,kind:'verify'|'reset') {
  const token = randomBytes(32).toString('hex');
  const origin = new URL(process.env.APP_URL!).origin;
  db.prepare('DELETE FROM account_tokens WHERE user_id = ? AND kind = ?').run(user.id,kind);
  db.prepare('INSERT INTO account_tokens VALUES (?,?,?,?)').run(hash(token),user.id,kind,Date.now()+(kind==='reset'?3600000:86400000));
  const url = `${origin}/#${kind}=${token}`;
  db.prepare('INSERT INTO mail_outbox(user_id,recipient,subject,body,created_at,delivery_id) VALUES (?,?,?,?,?,?)').run(user.id,user.email,kind==='reset'?'VibeCheck şifre sıfırlama':'VibeCheck e-posta doğrulama',`${kind==='reset'?'Şifreni sıfırlamak':'E-posta adresini doğrulamak'} için bağlantıyı aç:\n${url}\nBu isteği sen yapmadıysan işlem yapmana gerek yok.`,Date.now(),randomUUID());
}
export function startMailWorker(db:Database.Database) {
  let busy=false,stopping=false;
  const deliver = async () => {
    if(stopping || busy || !emailEnabled() || process.env.MAIL_TRANSPORT==='outbox') return;
    busy=true;
    try {
      const messages = db.prepare("SELECT * FROM mail_outbox WHERE status = 'pending' AND attempts < 6 AND next_attempt <= ? ORDER BY id LIMIT 5").all(Date.now()) as any[];
      for(const message of messages) {
        if(stopping)break;
        try {
          const response = await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.MAIL_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':`vibe-mail-${message.delivery_id}`},body:JSON.stringify({from:process.env.MAIL_FROM,to:[message.recipient],subject:message.subject,text:message.body}),signal:AbortSignal.timeout(15000)});
          if(!response.ok) throw new Error('Mail provider rejected request');
          db.prepare("UPDATE mail_outbox SET status = 'sent', body = '' WHERE id = ?").run(message.id);
        } catch { db.prepare("UPDATE mail_outbox SET attempts = attempts + 1,next_attempt = ?,status=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END WHERE id = ?").run(Date.now()+Math.min(3600000,30000*2**message.attempts),message.id); }
      }
    } finally { busy=false; }
  };
  const stop=recurringJob(db,'account-mail',30000,deliver);
  return async () => {stopping=true;await stop();};
}
export function installPublicRecovery(app:Express,db:Database.Database) {
  const attempts=new Map<string,{count:number;until:number}>();
  app.get('/api/auth/capabilities',(_req,res)=>res.json({emailEnabled:emailEnabled(),moderator:isModerator(res.locals.user)}));
  app.post('/api/recovery/:action',asyncRoute(async(req,res)=>{
    const now=Date.now();for(const [key,item] of attempts)if(item.until<=now)attempts.delete(key);
    const key=req.ip||'unknown';const item=attempts.get(key)||{count:0,until:now+900000};attempts.set(key,item);
    if(++item.count>15){res.status(429).json({error:'Çok fazla deneme. 15 dakika sonra tekrar deneyin.'});return;}
    const {action}=req.params;const {email,token,password}=req.body||{};
    if(action==='forgot') {
      if(!emailEnabled()){res.status(503).json({error:'E-posta gönderimi şu anda kullanılamıyor.'});return;}
      if(typeof email!=='string'||email.length>254){res.status(400).json({error:'Geçerli e-posta girin.'});return;}
      const user:any=db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
      if(user)db.transaction(()=>queueAccountMail(db,user,'reset'))();
      res.json({success:true,message:'Hesap bulunuyorsa şifre sıfırlama bağlantısı gönderim kuyruğuna alındı.'});return;
    }
    if(!['verify','reset'].includes(action)||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)){res.status(400).json({error:'Bağlantı geçersiz.'});return;}
    if(action==='reset'&&(typeof password!=='string'||password.length<10||password.length>128)){res.status(400).json({error:'Şifre 10–128 karakter olmalı.'});return;}
    let newSalt:string|undefined, newHash:string|undefined;
    if(action==='reset'){
      if(!db.prepare('SELECT 1 FROM account_tokens WHERE token_hash = ? AND kind = ? AND expires > ?').get(hash(token),action,Date.now())){res.status(400).json({error:'Bağlantının süresi dolmuş veya daha önce kullanılmış.'});return;}
      newSalt=randomBytes(16).toString('hex');newHash=(await passwordHash(password,newSalt)).toString('hex');
    }
    const result=db.transaction(()=>{
      const record:any=db.prepare('SELECT * FROM account_tokens WHERE token_hash = ? AND kind = ? AND expires > ?').get(hash(token),action,Date.now());
      if(!record)return false;
      if(action==='verify')db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(record.user_id);
      else {
        db.prepare('UPDATE users SET salt = ?,password_hash = ? WHERE id = ?').run(newSalt,newHash,record.user_id);
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(record.user_id);
      }
      db.prepare('DELETE FROM account_tokens WHERE user_id = ? AND kind = ?').run(record.user_id,action);
      return true;
    })();
    if(!result){res.status(400).json({error:'Bağlantının süresi dolmuş veya daha önce kullanılmış.'});return;}
    res.json({success:true});
  }));
}
export function installAccountTools(app:Express,db:Database.Database) {
  app.get('/api/account/sessions',(_req,res)=>{
    const rows:any[]=db.prepare('SELECT token_hash,expires,created_at,last_seen,agent FROM sessions WHERE user_id = ? AND expires > ? ORDER BY created_at DESC').all(res.locals.user.id,Date.now());
    res.json(rows.map(row=>({id:row.token_hash,current:row.token_hash===res.locals.sessionHash,expires:row.expires,createdAt:row.created_at,lastSeen:row.last_seen,agent:row.agent||'Önceki oturum'})));
  });
  app.post('/api/account/sessions/revoke',mutation(db,(req,res)=>{
    if(req.body?.others===true)db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(res.locals.user.id,res.locals.sessionHash);
    else if(typeof req.body?.id==='string'&&req.body.id!==res.locals.sessionHash)db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash = ?').run(res.locals.user.id,req.body.id);
    else {res.status(400).json({error:'Başka bir oturum seçin.'});return;}
    res.json({success:true});
  }));
  app.post('/api/account/profile',mutation(db,(req,res)=>{
    const {name}=req.body||{};if(typeof name!=='string'||!name.trim()||name.length>60){res.status(400).json({error:'Ad 1–60 karakter olmalı.'});return;}
    const username=(typeof req.body.username==='string'?req.body.username.trim().toLowerCase():null);if(req.body.username!==undefined){if(!validUsername(username)){res.status(400).json({error:'Kullanıcı adı 3–24 karakter; küçük harf, rakam ve alt çizgi olmalı.'});return;}if(db.prepare('SELECT id FROM users WHERE username = ? AND id != ?').get(username,res.locals.user.id)){res.status(409).json({error:'Bu kullanıcı adı kullanılıyor.'});return;}db.prepare('UPDATE users SET username = ? WHERE id = ?').run(username,res.locals.user.id);}
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(),res.locals.user.id);
    res.json({success:true,name:name.trim()});
  }));
  app.post('/api/account/verify-email',mutation(db,(req,res)=>{
    if(!emailEnabled()){res.status(503).json({error:'E-posta gönderimi şu anda kullanılamıyor.'});return;}
    const user:any=db.prepare('SELECT * FROM users WHERE id = ?').get(res.locals.user.id);
    if(user.email_verified){res.json({success:true});return;}
    const recent:any=db.prepare("SELECT id FROM mail_outbox WHERE user_id = ? AND subject = ? AND created_at > ?").get(user.id,'VibeCheck e-posta doğrulama',Date.now()-60000);
    if(recent){res.status(429).json({error:'Yeni bağlantı istemeden önce bir dakika bekleyin.'});return;}
    queueAccountMail(db,user,'verify');res.json({success:true,message:'Doğrulama bağlantısı gönderim kuyruğuna alındı.'});
  }));
}
