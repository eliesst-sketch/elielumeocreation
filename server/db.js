/**
 * Couche base de données — 3 modes, même interface :
 *   1. Supabase / Postgres  (DATABASE_URL)          → production
 *   2. SQLite via node:sqlite (node >= 22)          → dev sans rien installer
 *   3. Fichier JSON                                  → fallback zéro dépendance
 *
 * En prod : ajoute `npm install pg` et utilise DATABASE_URL.
 * Supabase : Project Settings → Database → Connection string (URI).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });

export const MODE = process.env.DATABASE_URL ? 'postgres' : (() => {
  try { return 'sqlite'; } catch { return 'json'; }
})();

export const uid = (p = 'u') => `${p}_${crypto.randomBytes(8).toString('hex')}`;
export const now = () => Date.now();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT,
  plan TEXT DEFAULT 'starter',
  cycle TEXT DEFAULT 'free',
  credits INTEGER DEFAULT 3,
  quota INTEGER DEFAULT 3,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  email_verified INTEGER DEFAULT 0,
  quota_period TEXT,
  quota_used INTEGER DEFAULT 0,
  subscriptions_status TEXT,
  canceled_at BIGINT,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  used_at BIGINT
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS credits_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT,
  ref TEXT,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  plan TEXT,
  amount INTEGER NOT NULL,
  currency TEXT DEFAULT 'eur',
  provider TEXT,
  external_id TEXT,
  status TEXT DEFAULT 'paid',  -- 'paid' | 'orphan' (aucun compte à créditer)
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  type TEXT,
  created_at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL,
  payload TEXT,
  result TEXT,
  cost INTEGER DEFAULT 0,
  created_at BIGINT NOT NULL
);
`;

export function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(password, s, 32).toString('hex');
  return `${s}:${h}`;
}
export function verifyPassword(password, stored) {
  if (!stored) return false;
  const [salt] = stored.split(':');
  const candidate = hashPassword(password, salt);
  const a = Buffer.from(candidate), b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------------------------------------------------------------ */
/*  Implémentation SQLite (node:sqlite)                                */
/* ------------------------------------------------------------------ */
async function sqlite() {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path.join(DATA, 'lumeo.db'));
  db.exec(SCHEMA);
  const run = (sql, ...p) => db.prepare(sql).run(...p);
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const one = (sql, ...p) => db.prepare(sql).get(...p);

  return {
    kind: 'sqlite',
    async createUser({ email, name, passwordHash }) {
      const id = uid();
      run(`INSERT INTO users (id,email,name,password_hash,credits,quota,created_at)
           VALUES (?,?,?,?,3,3,?)`, id, email.toLowerCase(), name, passwordHash, now());
      return this.findUserById(id);
    },
    async findUserByEmail(email) { return one('SELECT * FROM users WHERE email = ?', email.toLowerCase()); },
    async findUserById(id) { return one('SELECT * FROM users WHERE id = ?', id); },
    async updateUser(id, patch) {
      const keys = Object.keys(patch);
      if (!keys.length) return this.findUserById(id);
      run(`UPDATE users SET ${keys.map((k) => k + ' = ?').join(', ')} WHERE id = ?`,
        ...keys.map((k) => patch[k]), id);
      return this.findUserById(id);
    },
    async addCredits(userId, amount, reason, ref) {
      run(`INSERT INTO credits_ledger (id,user_id,amount,reason,ref,created_at) VALUES (?,?,?,?,?,?)`,
        uid('led'), userId, amount, reason, ref || null, now());
      run('UPDATE users SET credits = credits + ? WHERE id = ?', amount, userId);
      return (await this.findUserById(userId)).credits;
    },
    /* ---- Stripe : retrouver un client + idempotence des webhooks ---- */
    async findUserByStripeCustomer(customerId) {
      return one('SELECT * FROM users WHERE stripe_customer_id = ?', customerId);
    },
    async hasEvent(id) { return Boolean(one('SELECT id FROM events WHERE id = ?', id)); },
    async addEvent(id, type) { run('INSERT OR IGNORE INTO events (id,type,created_at) VALUES (?,?,?)', id, type, now()); },
    async listUsers(limit = 500) { return all('SELECT * FROM users ORDER BY created_at DESC LIMIT ?', limit); },
    /* ---- comptabilité : un enregistrement par paiement encaissé ---- */
    async addPayment(p) {
      run('INSERT INTO payments (id,user_id,plan,amount,currency,provider,external_id,status,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
        uid('pay'), p.userId || null, p.plan || null, p.amount, p.currency || 'eur', p.provider || 'stripe', p.externalId || null, p.status || 'paid', p.at || now());
      return true;
    },
    async listPayments(since = 0) {
      return all('SELECT * FROM payments WHERE created_at >= ? ORDER BY created_at DESC', since);
    },
    async createSession(userId, ttlDays = 30) {
      const token = crypto.randomBytes(32).toString('hex');
      run('INSERT INTO sessions (token,user_id,created_at,expires_at) VALUES (?,?,?,?)',
        token, userId, now(), now() + ttlDays * 864e5);
      return token;
    },
    async userByToken(token) {
      const s = one('SELECT * FROM sessions WHERE token = ?', token);
      if (!s || s.expires_at < now()) return null;
      return this.findUserById(s.user_id);
    },
    async deleteSession(token) { run('DELETE FROM sessions WHERE token = ?', token); },
    async createToken(userId, kind, ttlHours = 24) {
      const t = crypto.randomBytes(24).toString('hex');
      run('INSERT INTO tokens (token,user_id,kind,created_at,expires_at) VALUES (?,?,?,?,?)',
        t, userId, kind, now(), now() + ttlHours * 36e5);
      return t;
    },
    async consumeToken(token, kind) {
      const t = one('SELECT * FROM tokens WHERE token = ? AND kind = ?', token, kind);
      if (!t || t.expires_at < now() || t.used_at) return null;
      run('UPDATE tokens SET used_at = ? WHERE token = ?', now(), token);
      return this.findUserById(t.user_id);
    },
    async deleteTokens(userId, kind) { run('DELETE FROM tokens WHERE user_id = ? AND kind = ?', userId, kind); },
    async peekToken(token, kind) {
      const t = one('SELECT * FROM tokens WHERE token = ? AND kind = ?', token, kind);
      if (!t || t.expires_at < now() || t.used_at) return null;
      return this.findUserById(t.user_id);
    },
    async deleteSessions(userId) { run('DELETE FROM sessions WHERE user_id = ?', userId); },
    async saveJob(job) {
      run(`INSERT INTO jobs (id,user_id,status,payload,result,cost,created_at) VALUES (?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET status=excluded.status, result=excluded.result`,
        job.id, job.userId, job.status, JSON.stringify(job.payload || {}), JSON.stringify(job.result || {}), job.cost || 0, now());
      return job;
    },
    async getJob(id) {
      const j = one('SELECT * FROM jobs WHERE id = ?', id);
      if (!j) return null;
      return { ...j, payload: JSON.parse(j.payload || '{}'), result: JSON.parse(j.result || '{}') };
    },
    async listJobs(userId) { return all('SELECT * FROM jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50', userId); },
  };
}

/* ------------------------------------------------------------------ */
/*  Implémentation Postgres / Supabase                                */
/* ------------------------------------------------------------------ */
async function postgres() {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await pool.query(SCHEMA.replace(/BIGINT/g, 'BIGINT').replace(/INTEGER DEFAULT/g, 'INTEGER DEFAULT'));

  return {
    kind: 'postgres',
    async createUser({ email, name, passwordHash }) {
      const id = uid();
      const r = await pool.query(
        `INSERT INTO users (id,email,name,password_hash,credits,quota,created_at)
         VALUES ($1,$2,$3,$4,3,3,$5) RETURNING *`,
        [id, email.toLowerCase(), name, passwordHash, now()]);
      return r.rows[0];
    },
    async findUserByEmail(email) {
      const r = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
      return r.rows[0] || null;
    },
    async findUserById(id) {
      const r = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
      return r.rows[0] || null;
    },
    async updateUser(id, patch) {
      const keys = Object.keys(patch);
      if (!keys.length) return this.findUserById(id);
      const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
      const r = await pool.query(`UPDATE users SET ${sets} WHERE id = $1 RETURNING *`, [id, ...keys.map((k) => patch[k])]);
      return r.rows[0];
    },
    async addCredits(userId, amount, reason, ref) {
      await pool.query('INSERT INTO credits_ledger (id,user_id,amount,reason,ref,created_at) VALUES ($1,$2,$3,$4,$5,$6)',
        [uid('led'), userId, amount, reason, ref || null, now()]);
      const r = await pool.query('UPDATE users SET credits = credits + $2 WHERE id = $1 RETURNING credits', [userId, amount]);
      return r.rows[0].credits;
    },
    /* ---- Stripe : retrouver un client + idempotence des webhooks ---- */
    async findUserByStripeCustomer(customerId) {
      const r = await pool.query('SELECT * FROM users WHERE stripe_customer_id = $1', [customerId]);
      return r.rows[0] || null;
    },
    async hasEvent(id) {
      const r = await pool.query('SELECT id FROM events WHERE id = $1', [id]);
      return r.rows.length > 0;
    },
    async addEvent(id, type) {
      await pool.query('INSERT INTO events (id,type,created_at) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING', [id, type, now()]);
    },
    async listUsers(limit = 500) {
      const r = await pool.query('SELECT * FROM users ORDER BY created_at DESC LIMIT $1', [limit]);
      return r.rows;
    },
    /* ---- comptabilité : un enregistrement par paiement encaissé ---- */
    async addPayment(p) {
      await pool.query('INSERT INTO payments (id,user_id,plan,amount,currency,provider,external_id,status,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [uid('pay'), p.userId || null, p.plan || null, p.amount, p.currency || 'eur', p.provider || 'stripe', p.externalId || null, p.status || 'paid', p.at || now()]);
      return true;
    },
    async listPayments(since = 0) {
      const r = await pool.query('SELECT * FROM payments WHERE created_at >= $1 ORDER BY created_at DESC', [since]);
      return r.rows;
    },
    async createSession(userId, ttlDays = 30) {
      const token = crypto.randomBytes(32).toString('hex');
      await pool.query('INSERT INTO sessions (token,user_id,created_at,expires_at) VALUES ($1,$2,$3,$4)',
        [token, userId, now(), now() + ttlDays * 864e5]);
      return token;
    },
    async userByToken(token) {
      const r = await pool.query(
        `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = $1 AND s.expires_at > $2`, [token, now()]);
      return r.rows[0] || null;
    },
    async deleteSession(token) { await pool.query('DELETE FROM sessions WHERE token = $1', [token]); },
    async createToken(userId, kind, ttlHours = 24) {
      const t = crypto.randomBytes(24).toString('hex');
      await pool.query('INSERT INTO tokens (token,user_id,kind,created_at,expires_at) VALUES ($1,$2,$3,$4,$5)',
        [t, userId, kind, now(), now() + ttlHours * 36e5]);
      return t;
    },
    async consumeToken(token, kind) {
      const r = await pool.query(
        `SELECT * FROM tokens WHERE token = $1 AND kind = $2 AND used_at IS NULL AND expires_at > $3`,
        [token, kind, now()]);
      const t = r.rows[0];
      if (!t) return null;
      await pool.query('UPDATE tokens SET used_at = $1 WHERE token = $2', [now(), token]);
      return this.findUserById(t.user_id);
    },
    async deleteTokens(userId, kind) { await pool.query('DELETE FROM tokens WHERE user_id = $1 AND kind = $2', [userId, kind]); },
    async peekToken(token, kind) {
      const r = await pool.query(
        `SELECT * FROM tokens WHERE token = $1 AND kind = $2 AND used_at IS NULL AND expires_at > $3`,
        [token, kind, now()]);
      const t = r.rows[0];
      return t ? this.findUserById(t.user_id) : null;
    },
    async deleteSessions(userId) { await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId]); },
    async saveJob(job) {
      await pool.query(
        `INSERT INTO jobs (id,user_id,status,payload,result,cost,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET status = $3, result = $5`,
        [job.id, job.userId, job.status, JSON.stringify(job.payload || {}), JSON.stringify(job.result || {}), job.cost || 0, now()]);
      return job;
    },
    async getJob(id) {
      const r = await pool.query('SELECT * FROM jobs WHERE id = $1', [id]);
      return r.rows[0] || null;
    },
    async listJobs(userId) {
      const r = await pool.query('SELECT * FROM jobs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [userId]);
      return r.rows;
    },
  };
}

/* ------------------------------------------------------------------ */
/*  Fallback JSON (zéro dépendance)                                   */
/* ------------------------------------------------------------------ */
function jsonStore() {
  const file = path.join(DATA, 'db.json');
  const read = () => {
    const d = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    return { users: [], sessions: [], ledger: [], jobs: [], tokens: [], events: [], payments: [], ...d };
  };
  const write = (d) => fs.writeFileSync(file, JSON.stringify(d, null, 2));
  return {
    kind: 'json',
    async createUser({ email, name, passwordHash }) {
      const d = read();
      if (d.users.some((u) => u.email === email.toLowerCase())) { const e = new Error('email_taken'); e.code = 'email_taken'; throw e; }
      const u = { id: uid(), email: email.toLowerCase(), name, password_hash: passwordHash, plan: 'starter', cycle: 'free', credits: 3, quota: 3, created_at: now() };
      d.users.push(u); write(d);
      return u;
    },
    async findUserByEmail(email) { return read().users.find((u) => u.email === email.toLowerCase()) || null; },
    async findUserById(id) { return read().users.find((u) => u.id === id) || null; },
    async updateUser(id, patch) {
      const d = read();
      const u = d.users.find((x) => x.id === id);
      if (!u) return null;
      Object.assign(u, patch); write(d);
      return u;
    },
    async addCredits(userId, amount, reason, ref) {
      const d = read();
      const u = d.users.find((x) => x.id === userId);
      if (!u) return 0;
      u.credits += amount;
      d.ledger.push({ id: uid('led'), user_id: userId, amount, reason, ref, created_at: now() });
      write(d);
      return u.credits;
    },
    /* ---- Stripe : retrouver un client + idempotence des webhooks ---- */
    async findUserByStripeCustomer(customerId) {
      return read().users.find((u) => u.stripe_customer_id === customerId) || null;
    },
    async hasEvent(id) {
      return (read().events || []).some((e) => e.id === id);
    },
    async addEvent(id, type) {
      const d = read();
      d.events = d.events || [];
      if (!d.events.some((e) => e.id === id)) { d.events.push({ id, type, created_at: now() }); write(d); }
    },
    async listUsers(limit = 500) {
      return [...read().users].sort((a, b) => b.created_at - a.created_at).slice(0, limit);
    },
    /* ---- comptabilité : un enregistrement par paiement encaissé ---- */
    async addPayment(p) {
      const d = read();
      d.payments = d.payments || [];
      d.payments.push({ id: uid('pay'), user_id: p.userId || null, plan: p.plan || null, amount: p.amount, currency: p.currency || 'eur', provider: p.provider || 'stripe', external_id: p.externalId || null, status: p.status || 'paid', created_at: p.at || now() });
      write(d);
      return true;
    },
    async listPayments(since = 0) {
      return (read().payments || []).filter((x) => x.created_at >= since).sort((a, b) => b.created_at - a.created_at);
    },
    async createSession(userId, ttlDays = 30) {
      const d = read();
      const token = crypto.randomBytes(32).toString('hex');
      d.sessions.push({ token, user_id: userId, created_at: now(), expires_at: now() + ttlDays * 864e5 });
      write(d);
      return token;
    },
    async userByToken(token) {
      const d = read();
      const s = d.sessions.find((x) => x.token === token);
      if (!s || s.expires_at < now()) return null;
      return d.users.find((u) => u.id === s.user_id) || null;
    },
    async deleteSession(token) {
      const d = read();
      d.sessions = d.sessions.filter((s) => s.token !== token);
      write(d);
    },
    async createToken(userId, kind, ttlHours = 24) {
      const d = read();
      d.tokens ||= [];
      const t = crypto.randomBytes(24).toString('hex');
      d.tokens.push({ token: t, user_id: userId, kind, created_at: now(), expires_at: now() + ttlHours * 36e5, used_at: null });
      write(d);
      return t;
    },
    async consumeToken(token, kind) {
      const d = read();
      const t = (d.tokens || []).find((x) => x.token === token && x.kind === kind);
      if (!t || t.expires_at < now() || t.used_at) return null;
      t.used_at = now();
      write(d);
      return d.users.find((u) => u.id === t.user_id) || null;
    },
    async deleteTokens(userId, kind) {
      const d = read();
      d.tokens = (d.tokens || []).filter((t) => !(t.user_id === userId && t.kind === kind));
      write(d);
    },
    async peekToken(token, kind) {
      const d = read();
      const t = (d.tokens || []).find((x) => x.token === token && x.kind === kind);
      if (!t || t.expires_at < now() || t.used_at) return null;
      return d.users.find((u) => u.id === t.user_id) || null;
    },
    async deleteSessions(userId) {
      const d = read();
      d.sessions = d.sessions.filter((s) => s.user_id !== userId);
      write(d);
    },
    async saveJob(job) {
      const d = read();
      const i = d.jobs.findIndex((j) => j.id === job.id);
      if (i >= 0) d.jobs[i] = job; else d.jobs.push(job);
      write(d);
      return job;
    },
    async getJob(id) { return read().jobs.find((j) => j.id === id) || null; },
    async listJobs(userId) { return read().jobs.filter((j) => (j.userId || j.user_id) === userId); },
  };
}

/* ------------------------------------------------------------------ */
export async function getStore() {
  if (MODE === 'postgres') {
    try { return await postgres(); }
    catch (e) { console.warn('[db] postgres indisponible → fallback JSON :', e.message); }
  }
  try { return await sqlite(); }
  catch { /* node < 22 */ }
  return jsonStore();
}

/** Nettoie l'utilisateur avant de l'envoyer au client */
export const publicUser = (u) => u && ({
  id: u.id, email: u.email, name: u.name,
  plan: u.plan, cycle: u.cycle, credits: u.credits, quota: u.quota,
  emailVerified: Boolean(u.email_verified ?? u.emailVerified),
  createdAt: u.created_at || u.createdAt,
});
