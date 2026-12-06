import { installPlanIdeas } from './server/planIdeas';
import { installLinkPlans } from './server/linkPlans';
import {installOperations} from './server/operations';
import {installRealtime} from './server/realtime';
import {startReminderWorker} from './server/notifications';
import {installPublicProfile} from './server/publicProfile';
import { randomUUID } from 'node:crypto';
import { statfsSync, accessSync, mkdirSync, constants } from 'node:fs';
import { scheduleHousekeeping } from './server/housekeeping';
import { installAccountPrivacy } from './server/accountPrivacy';
import { validateRuntime } from './server/runtimeConfig';
import {installConnections} from './server/connections';
import {installActivityIdeas} from './server/activityIdeas';
import {installCommunityEvents} from './server/communityEvents';
import { installMapSearch } from './server/mapSearch';
import { installModeration } from "./server/moderation";
import { scheduleBackups } from "./server/maintenance";
import { installDiagnostics, recordServerError } from "./server/diagnostics";
import { mediaDirectory, installMedia } from "./server/media";
import { startMailWorker } from "./server/accountTools";
import { installNotifications } from "./server/notifications";
import { mutation } from "./server/mutations";
import { installSocial } from "./server/social";
import { searchVenues } from "./server/places";
import { installGroups } from "./server/groups";
import { installAccounts } from "./server/auth";
import { config } from "dotenv";
import { getVibeSuggestion } from "./server/gemini";
import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

config({ path: [".env.local", ".env"] });

const runtime = validateRuntime();
if(runtime.publicDeployment)for(const dir of [path.dirname(process.env.DB_PATH!),process.env.MEDIA_DIR!,process.env.BACKUP_DIR!])mkdirSync(dir,{recursive:true,mode:0o700});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database(process.env.DB_PATH || "vibecheck.db");
db.pragma('journal_mode = WAL');
db.pragma('busy_timeout = 5000');
db.pragma('synchronous = FULL');

// Initialize DB
db.exec(`
  CREATE TABLE IF NOT EXISTS vibe_ads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_name TEXT NOT NULL,
    activity TEXT NOT NULL,
    looking_for TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS feed_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_name TEXT NOT NULL,
    venue TEXT NOT NULL,
    activity TEXT NOT NULL,
    liked INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS buddies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_name TEXT NOT NULL,
    avatar_url TEXT NOT NULL,
    status TEXT NOT NULL,
    current_vibe TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS friend_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user TEXT NOT NULL,
    avatar_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
  );

  CREATE TABLE IF NOT EXISTS saved_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    category TEXT NOT NULL,
    rating REAL,
    image_url TEXT
  );

`);

// Existing demo rows stay unowned and are not exposed to signed-in users.
for (const table of ["vibe_ads", "feed_items", "buddies", "friend_requests", "saved_items"]) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some(column => column.name === "owner_id")) db.exec(`ALTER TABLE ${table} ADD COLUMN owner_id INTEGER REFERENCES users(id)`);
}

async function startServer() {
  const app = express();
  const PORT = runtime.port;
  if(runtime.proxy.length)app.set("trust proxy",runtime.proxy);

  app.disable("x-powered-by");
  app.use((req,res,next)=>{
    const requestId=randomUUID();res.setHeader('X-Request-ID',requestId);
    res.once('finish',()=>{if(res.statusCode>=500)console.error(JSON.stringify({event:'request_failed',requestId,method:req.method,status:res.statusCode}));});
    next();
  });
  app.use(express.json({ limit: "2mb" }));
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    if(runtime.publicDeployment)res.setHeader('Strict-Transport-Security','max-age=31536000');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Content-Security-Policy', [
        "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: blob: https:",
        "connect-src 'self'", "object-src 'none'", "base-uri 'none'",
        "frame-ancestors 'none'", "form-action 'self'",
      ].join('; '));
    }
    next();
  });
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.get('/ready', (_req,res) => {
    try {
      db.prepare('SELECT 1').get();
      if(runtime.publicDeployment){
        for(const dir of [path.dirname(path.resolve(process.env.DB_PATH!)),mediaDirectory(),path.resolve(process.env.BACKUP_DIR!)]){
          accessSync(dir,constants.W_OK);const disk=statfsSync(dir);if(disk.bavail*disk.bsize<100*1024*1024)throw new Error('Storage unavailable');
        }
      }
      res.json({status:'ready'});
    }
    catch {res.status(503).json({status:'unavailable'});}
  });
  installAccounts(app, db);
  installLinkPlans(app, db);
  const stopMailWorker = startMailWorker(db);
  db.pragma('foreign_keys = ON');
  installMapSearch(app);
  const stopGroups = installGroups(app, db);
  installNotifications(app, db);
  installConnections(app,db);
  installActivityIdeas(app,db);
  installSocial(app, db);
  installCommunityEvents(app,db);
  installModeration(app, db);
  installMedia(app, db);
  installPublicProfile(app,db);
  installDiagnostics(app, db);
  installAccountPrivacy(app,db);
  installOperations(app,db);
  const stopRealtime=installRealtime(app,db);
  const stopReminders=startReminderWorker(db);
  const stopBackups = scheduleBackups(db);
  const stopHousekeeping=scheduleHousekeeping(db);

  const aiRequests = new Map<string, { count: number; reset: number }>();
  app.use("/api/ai", (req, res, next) => {
    const now = Date.now();
    for (const [key, value] of aiRequests) if (value.reset <= now) aiRequests.delete(key);
    // Idea suggestions are computed locally and are tapped often; paid AI routes stay tight.
    const ideas = req.path === "/plan-ideas" || req.path === "/idea-places";
    const key = `${req.ip || "unknown"}${ideas ? ":ideas" : ""}`;
    const entry = aiRequests.get(key) || { count: 0, reset: now + 60_000 };
    if (entry.count >= (ideas ? 30 : 10)) {
      res.setHeader("Retry-After", Math.ceil((entry.reset - now) / 1000));
      res.status(429).json({ error: "Çok fazla istek gönderildi. Bir dakika sonra tekrar deneyin." });
      return;
    }
    entry.count++;
    aiRequests.set(key, entry);
    next();
  });

  installPlanIdeas(app, db);

  const validText = (value: unknown, max = 200): value is string =>
    typeof value === "string" && value.trim().length > 0 && value.length <= max;

  const aiError = (res: express.Response, error: unknown) => {
    const missingKey = error instanceof Error && error.message === "AI_NOT_CONFIGURED";
    res.status(missingKey ? 503 : 502).json({ error: missingKey
      ? "AI servisi yapılandırılmamış. Sunucu API anahtarını kontrol edin."
      : "Öneri şu anda oluşturulamadı. Lütfen tekrar deneyin." });
  };

  app.post("/api/ai/suggestion", async (req, res) => {
    const { groupSize, environment = "Any", category } = req.body || {};
    if (!validText(groupSize, 40) || !validText(environment, 40) || (category !== undefined && !validText(category, 80))) {
      res.status(400).json({ error: "Grup, ortam veya kategori bilgisi geçersiz." });
      return;
    }
    try { res.json(await getVibeSuggestion(groupSize, environment, category)); }
    catch (error) { aiError(res, error); }
  });

  app.post("/api/ai/venues", async (req, res) => {
    const { activity, city } = req.body || {};
    if (!validText(activity) || !validText(city, 100)) {
      res.status(400).json({ error: "Etkinlik bilgisi geçersiz." });
      return;
    }
    try { res.json(await searchVenues(activity, city)); }
    catch (error) {
      res.status(error instanceof Error && error.message === 'PLACES_NOT_CONFIGURED' ? 503 : 502).json({ error: error instanceof Error && error.message === 'PLACES_NOT_CONFIGURED'
        ? 'Mekân araması için sunucuda GOOGLE_PLACES_API_KEY yapılandırılmalı.' : 'Mekân araması tamamlanamadı. Tekrar deneyin.' });
    }
  });

  // API Routes
  app.get("/api/ads", (req, res) => {
    const ads = db.prepare("SELECT * FROM vibe_ads WHERE owner_id = ? ORDER BY created_at DESC").all(res.locals.user.id);
    res.json(ads);
  });

  app.post("/api/ads", mutation(db, (req, res) => {
    const { activity, looking_for } = req.body || {};
    const user_name = res.locals.user.name;
    if (!validText(activity) || !validText(looking_for, 500)) { res.status(400).json({ error: "Geçersiz ilan." }); return; }
    const info = db.prepare("INSERT INTO vibe_ads (user_name, activity, looking_for, owner_id) VALUES (?, ?, ?, ?)").run(user_name, activity, looking_for, res.locals.user.id);
    res.json({ id: info.lastInsertRowid });
  }));

  app.get("/api/feed", (req, res) => {
    const feed = db.prepare("SELECT * FROM feed_items WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20").all(res.locals.user.id);
    res.json(feed);
  });

  app.post("/api/feed", mutation(db, (req, res) => {
    const { venue, activity } = req.body || {};
    const user_name = res.locals.user.name;
    if (!validText(venue) || !validText(activity)) { res.status(400).json({ error: "Geçersiz paylaşım." }); return; }
    db.prepare("INSERT INTO feed_items (user_name, venue, activity, owner_id) VALUES (?, ?, ?, ?)").run(user_name, venue, activity, res.locals.user.id);
    res.json({ success: true });
  }));

  app.get("/api/buddies", (req, res) => {
    const buddies = db.prepare("SELECT * FROM buddies WHERE owner_id = ?").all(res.locals.user.id);
    res.json(buddies);
  });

  app.get("/api/requests", (req, res) => {
    const requests = db.prepare("SELECT * FROM friend_requests WHERE status = 'pending' AND owner_id = ?").all(res.locals.user.id);
    res.json(requests);
  });

  app.post('/api/saved', mutation(db, (req, res) => {
    const { name, type, category } = req.body || {};
    if (!validText(name) || !['activity', 'location'].includes(type) || !validText(category, 100)) { res.status(400).json({ error: 'Geçersiz kayıt.' }); return; }
    const exists = db.prepare('SELECT id FROM saved_items WHERE owner_id = ? AND name = ? AND type = ?').get(res.locals.user.id, name, type);
    if (!exists) db.prepare('INSERT INTO saved_items(name, type, category, owner_id) VALUES (?, ?, ?, ?)').run(name, type, category, res.locals.user.id);
    res.json({ success: true });
  }));
  app.delete('/api/saved/:id', mutation(db, (req, res) => {
    const result = db.prepare('DELETE FROM saved_items WHERE id = ? AND owner_id = ?').run(req.params.id, res.locals.user.id);
    res.status(result.changes ? 200 : 404).json(result.changes ? { success: true } : { error: 'Kayıt bulunamadı.' });
  }));

  app.get("/api/saved", (req, res) => {
    const saved = db.prepare("SELECT * FROM saved_items WHERE owner_id = ?").all(res.locals.user.id);
    res.json(saved);
  });

  app.post("/api/requests/:id", mutation(db, (req, res) => {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!["accepted", "declined"].includes(status)) { res.status(400).json({ error: "Geçersiz durum." }); return; }
    const result = db.prepare("UPDATE friend_requests SET status = ? WHERE id = ? AND owner_id = ? AND status = 'pending'").run(status, id, res.locals.user.id);
    if (!result.changes) { res.status(404).json({ error: "Arkadaşlık isteği bulunamadı." }); return; }
    res.json({ success: true });
  }));

  app.use("/api", (_req, res) => res.status(404).json({ error: "API adresi bulunamadı." }));
  app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    recordServerError(db,error,res.locals.user?.id);
    res.status(error.status === 413 ? 413 : error.status === 503 ? 503 : error instanceof SyntaxError ? 400 : 500).json({ error: error.status === 413 ? "Gönderilen veri çok büyük." : error.status === 503 ? "Sunucu meşgul. Biraz sonra tekrar deneyin." : error instanceof SyntaxError ? "Geçersiz JSON." : "İşlem tamamlanamadı." });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist/index.html"));
    });
  }

  const server = app.listen(PORT, process.env.HOST || "127.0.0.1", () => {
    console.log(`VibeCheck server running on http://localhost:${PORT}`);
  });
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
    const mailStopped=stopMailWorker();
    const groupsStopped=stopGroups();
    stopRealtime();
    const housekeepingStopped=stopHousekeeping();
    server.close(async () => { await housekeepingStopped; await mailStopped; await groupsStopped; await stopReminders(); await stopBackups(); db.close(); process.exit(0); });
    setTimeout(() => process.exit(1), 5000).unref();
  });
}

startServer();
