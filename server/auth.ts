import { passwordHash, verifyPassword, asyncRoute } from './passwords';
import {validUsername} from './identity';
import { initAccountTools, installPublicRecovery, installAccountTools, emailEnabled, queueAccountMail } from "./accountTools";
import { installPublicLinkPlans } from './linkPlans';
import { mutation } from "./mutations";
import { randomBytes, createHash } from 'node:crypto';
import type { Express, Request, Response, NextFunction } from 'express';
import type Database from 'better-sqlite3';

export function installAccounts(app: Express, db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    password_hash TEXT NOT NULL, salt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_documents (
    user_id INTEGER NOT NULL REFERENCES users(id), key TEXT NOT NULL, value TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(user_id, key)
  );`);
  if(!(db.prepare('PRAGMA table_info(users)').all() as {name:string}[]).some(c=>c.name==='username'))db.exec('ALTER TABLE users ADD COLUMN username TEXT');
  db.exec("UPDATE users SET username = 'kullanici_' || id WHERE username IS NULL;CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users(username)");
  initAccountTools(db);
  const digest = (token: string) => createHash('sha256').update(token).digest('hex');
  const publicUser = (user: any) => ({ id: user.id, name: user.name, username:user.username, email: user.email, emailVerified: !!user.email_verified });
  const cookie = (token: string, maxAge: number) => `vibe_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
  const attempts = new Map<string, { count: number; expires: number }>();
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      const expected = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? new URL(process.env.APP_URL).origin : `${req.protocol}://${req.get('host')}`;
      if ((origin && origin !== expected) || req.get('sec-fetch-site') === 'cross-site') {
        res.status(403).json({ error: 'Bu kaynaktan yapılan isteğe izin verilmiyor.' }); return;
      }
    }
    const token = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith('vibe_session='))?.slice(13);
    if (token) {
      const row = db.prepare('SELECT u.*,s.token_hash AS session_hash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ? AND u.deleted_at IS NULL').get(digest(token), Date.now());
      if (row) {
        res.locals.user = publicUser(row); res.locals.sessionHash = (row as any).session_hash;
        db.prepare('UPDATE sessions SET last_seen = ? WHERE token_hash = ? AND last_seen < ?').run(Date.now(),res.locals.sessionHash,Date.now()-300000);
      }
    }
    next();
  });
  app.get('/api/auth/me', (_req, res) => res.json({ user: res.locals.user || null }));
  const establishSession = (res: Response, user: any) => {
    const token = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
    db.prepare('INSERT INTO sessions(token_hash,user_id,expires,created_at,last_seen,agent) VALUES (?, ?, ?, ?, ?, ?)').run(digest(token), user.id, Date.now()+7*86400000,Date.now(),Date.now(),'Web oturumu');
    res.setHeader('Set-Cookie', cookie(token, 7 * 86400));
    res.json({ user: publicUser(user) });
  };
  app.post('/api/auth/:action', asyncRoute(async (req, res) => {
    const action = req.params.action;
    if (action === 'logout') {
      const token = req.headers.cookie?.split(';').map(p => p.trim()).find(p => p.startsWith('vibe_session='))?.slice(13);
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(token));
      res.setHeader('Set-Cookie', cookie('', 0)); res.json({ success: true }); return;
    }
    if (!['login', 'register'].includes(action)) { res.status(404).json({ error: 'İşlem bulunamadı.' }); return; }
    const now = Date.now();
    for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key);
    const key = req.ip || 'unknown';
    const attempt = attempts.get(key) || { count: 0, expires: now + 15 * 60_000 };
    if (++attempt.count > (Number(process.env.AUTH_ATTEMPTS_PER_15_MIN) || 30)) { res.status(429).json({ error: 'Çok fazla deneme. 15 dakika sonra tekrar deneyin.' }); return; }
    attempts.set(key, attempt);
    const { email, password, name } = req.body || {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || typeof password !== 'string' || password.length < 10 || password.length > 128 || (action === 'register' && (typeof name !== 'string' || !name.trim() || name.length > 60))) {
      res.status(400).json({ error: 'Geçerli e-posta, ad ve en az 10 karakterli şifre girin.' }); return;
    }
    const normalized = email.trim().toLowerCase();
    const user: any = db.prepare('SELECT * FROM users WHERE email = ?').get(normalized);
    if (action === 'register') {
      if (user) { res.status(409).json({ error: 'Bu e-posta ile kayıt yapılamadı. Giriş yapmayı deneyin.' }); return; }
      const username=typeof req.body.username==='string'&&req.body.username.trim()?req.body.username.trim().toLowerCase():`u_${randomBytes(5).toString('hex')}`;
      if(!validUsername(username)){res.status(400).json({error:'Kullanıcı adı 3–24 karakter olmalı; küçük harf, rakam ve alt çizgi kullanın.'});return;}
      if(db.prepare('SELECT id FROM users WHERE username = ?').get(username)){res.status(409).json({error:'Bu kullanıcı adı kullanılıyor.'});return;}
      const salt = randomBytes(16).toString('hex');
      const hash = (await passwordHash(password, salt)).toString('hex');
      if(db.prepare('SELECT id FROM users WHERE email = ? OR username = ?').get(normalized,username)){res.status(409).json({error:'E-posta veya kullanıcı adı kullanılıyor.'});return;}
      const result = db.prepare('INSERT INTO users(email, name, password_hash, salt,username) VALUES (?, ?, ?, ?, ?)').run(normalized, name.trim(), hash, salt,username);
      const created = { id: Number(result.lastInsertRowid), name: name.trim(), username, email: normalized };
      if(emailEnabled()) db.transaction(()=>queueAccountMail(db,created,'verify'))();
      establishSession(res, created); return;
    }
    if (!await verifyPassword(password,user) || !db.prepare('SELECT id FROM users WHERE id = ? AND password_hash = ?').get(user.id,user.password_hash)) {
      res.status(401).json({ error: 'E-posta veya şifre yanlış.' }); return;
    }
    establishSession(res, user);
  }));
  installPublicRecovery(app,db);
  installPublicLinkPlans(app,db);
  const actions = new Map<number, { count: number; reset: number }>();
  app.use('/api', (req, res, next) => {
    if (!res.locals.user) { res.status(401).json({ error: 'Bu işlem için giriş yapmalısınız.' }); return; }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const now = Date.now();
      for (const [key, value] of actions) if (value.reset <= now) actions.delete(key);
      const id = res.locals.user.id;
      const value = actions.get(id) || { count: 0, reset: now + 60_000 };
      actions.set(id, value);
      if (++value.count > 120) {
        res.setHeader('Retry-After', Math.ceil((value.reset - now) / 1000));
        res.status(429).json({ error: 'Çok fazla işlem. Bir dakika sonra tekrar deneyin.' }); return;
      }
    }
    next();
  });
  installAccountTools(app,db);
  const allowedKey = (key: string) => /^(squads|social-posts|memories|events|locations|chat|preferences|plan-[a-zA-Z0-9-]+)$/.test(key);
  app.get('/api/state/:key', (req, res) => {
    if (!allowedKey(req.params.key)) { res.status(400).json({ error: 'Geçersiz veri anahtarı.' }); return; }
    const row: any = db.prepare('SELECT value, revision FROM user_documents WHERE user_id = ? AND key = ?').get(res.locals.user.id, req.params.key);
    res.json(row ? { value: JSON.parse(row.value), revision: row.revision } : { value: null, revision: 0 });
  });
  app.put('/api/state/:key', mutation(db, (req, res) => {
    const { value, revision } = req.body || {};
    if (!allowedKey(req.params.key) || value === undefined || !Number.isInteger(revision) || revision < 0) { res.status(400).json({ error: 'Geçersiz kayıt.' }); return; }
    if(req.params.key==='memories'&&Array.isArray(value)){
      const urls=value.flatMap((m:any)=>[m?.coverImage,...(Array.isArray(m?.photos)?m.photos:[])]).filter((url:any)=>typeof url==='string'&&url.startsWith('/api/media/'));
      if(urls.some((url:string)=>!db.prepare('SELECT id FROM media_files WHERE id = ? AND user_id = ? AND deleted_at IS NULL').get(url.slice('/api/media/'.length),res.locals.user.id))){res.status(409).json({error:'Bu albümde silinmiş veya erişilemeyen fotoğraf var. Güncel albümü alıp tekrar deneyin.'});return;}
    }
    const save = db.transaction(() => {
      const current: any = db.prepare('SELECT revision FROM user_documents WHERE user_id = ? AND key = ?').get(res.locals.user.id, req.params.key);
      if ((current?.revision || 0) !== revision) return false;
      db.prepare('INSERT INTO user_documents(user_id, key, value, revision) VALUES (?, ?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, revision = excluded.revision').run(res.locals.user.id, req.params.key, JSON.stringify(value), revision + 1);
      return true;
    });
    if (!save()) { res.status(409).json({ error: 'Veri başka bir sekmede değişti. Taslağınızı koruyarak sürümleri karşılaştırın.' }); return; }
    res.json({ revision: revision + 1 });
  }));
}
