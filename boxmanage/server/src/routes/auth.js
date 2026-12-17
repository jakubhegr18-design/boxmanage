const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { db, logMovement } = require('../db');
const { signToken, requireAuth, requireAdmin } = require('../auth');

const router = express.Router();

// --- Recovery key (one-time, per-user) ---
// Stored only as bcrypt hash. Plaintext is shown once on generation/print.
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
function generateRecoveryKey() {
  const bytes = crypto.randomBytes(20);
  let raw = '';
  for (let i = 0; i < 20; i++) raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  // BM-XXXXX-XXXXX-XXXXX-XXXXX
  return 'BM-' + raw.match(/.{1,5}/g).join('-');
}
function normalizeRecoveryKey(v) {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function recoveryStatus(user) {
  return {
    active: !!user.recovery_key_hash,
    created_at: user.recovery_key_created_at || null,
  };
}

// Simple in-memory rate limit for unauthenticated recovery reset.
const resetAttempts = new Map(); // key -> { count, resetAt }
function rateLimitReset(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const limit = 10;
  const entry = resetAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    resetAttempts.set(ip, { count: 1, resetAt: now + windowMs });
    return next();
  }
  entry.count += 1;
  if (entry.count > limit) {
    return res.status(429).json({ error: 'P??li? mnoho pokus?. Zkuste to znovu pozd?ji.' });
  }
  return next();
}

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username.toLowerCase().trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: '?patn? u?ivatelsk? jm?no nebo heslo' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json(publicUser(req.user));
});

router.post('/register', requireAuth, requireAdmin, (req, res) => {
  const { username, password, role } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  if (String(password).length < 4) return res.status(400).json({ error: 'Heslo mus? m?t alespo? 4 znaky' });
  const name = String(username).toLowerCase().trim();
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(name);
  if (existing) return res.status(409).json({ error: 'U?ivatel u? existuje' });
  const hash = bcrypt.hashSync(String(password), 10);
  const r = db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
    .run(name, hash, role === 'admin' ? 'admin' : 'user');
  res.status(201).json(publicUser(db.prepare('SELECT id, username, role, created_at FROM users WHERE id = ?').get(r.lastInsertRowid)));
});

router.patch('/password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(String(currentPassword || ''), user.password_hash)) {
    return res.status(400).json({ error: 'Sou?asn? heslo je ?patn?' });
  }
  if (!newPassword || String(newPassword).length < 4) return res.status(400).json({ error: 'Heslo mus? m?t alespo? 4 znaky' });
  db.prepare("UPDATE users SET password_hash = ?, token_version = COALESCE(token_version,0) + 1 WHERE id = ?")
    .run(bcrypt.hashSync(String(newPassword), 10), req.user.id);
  const updated = db.prepare('SELECT id, username, role, created_at FROM users WHERE id = ?').get(req.user.id);
  res.json({ ok: true, token: signToken(updated) });
});

router.patch('/username', requireAuth, (req, res) => {
  const { currentPassword, newUsername } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(String(currentPassword || ''), user.password_hash)) {
    return res.status(400).json({ error: 'Sou?asn? heslo je ?patn?' });
  }
  const name = String(newUsername || '').toLowerCase().trim();
  if (!name) return res.status(400).json({ error: 'U?ivatelsk? jm?no je povinn?' });
  if (name.length > 50) return res.status(400).json({ error: 'U?ivatelsk? jm?no je moc dlouh? (max 50 znak?)' });
  if (name === user.username) return res.json(publicUser({ id: user.id, username: user.username, role: user.role, created_at: user.created_at }));
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(name);
  if (existing) return res.status(409).json({ error: 'Toto u?ivatelsk? jm?no u? pou??v? jin? ??et' });
  db.prepare('UPDATE users SET username = ? WHERE id = ?').run(name, req.user.id);
  res.json(publicUser(db.prepare('SELECT id, username, role, created_at FROM users WHERE id = ?').get(req.user.id)));
});

// Recovery key status for current user.
router.get('/recovery-key', requireAuth, (req, res) => {
  const user = db.prepare('SELECT recovery_key_hash, recovery_key_created_at FROM users WHERE id = ?').get(req.user.id);
  res.json(recoveryStatus(user || {}));
});

// Generate (or replace) recovery key for current user. Plaintext returned ONCE.
router.post('/recovery-key', requireAuth, (req, res) => {
  const { currentPassword } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(String(currentPassword || ''), user.password_hash)) {
    return res.status(400).json({ error: 'Sou?asn? heslo je ?patn?' });
  }
  const key = generateRecoveryKey();
  const hash = bcrypt.hashSync(normalizeRecoveryKey(key), 10);
  const createdAt = new Date().toISOString();
  db.prepare('UPDATE users SET recovery_key_hash = ?, recovery_key_created_at = ? WHERE id = ?')
    .run(hash, createdAt, req.user.id);
  res.json({ key, created_at: createdAt, username: user.username });
});

// Deactivate recovery key for current user.
router.delete('/recovery-key', requireAuth, (req, res) => {
  const { currentPassword } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(String(currentPassword || ''), user.password_hash)) {
    return res.status(400).json({ error: 'Sou?asn? heslo je ?patn?' });
  }
  db.prepare('UPDATE users SET recovery_key_hash = NULL, recovery_key_created_at = NULL WHERE id = ?').run(req.user.id);
  res.json({ ok: true });
});

// One-time password reset using username + recovery key.
router.post('/password/reset', rateLimitReset, (req, res) => {
  const { username, recoveryKey, newPassword } = req.body || {};
  const name = String(username || '').toLowerCase().trim();
  const keyNorm = normalizeRecoveryKey(recoveryKey);
  if (!name || !keyNorm || !newPassword) {
    return res.status(400).json({ error: 'Vypl? u?ivatelsk? jm?no, obnovovac? kl?? a nov? heslo' });
  }
  if (String(newPassword).length < 4) return res.status(400).json({ error: 'Heslo mus? m?t alespo? 4 znaky' });
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(name);
  // Generic error to avoid leaking whether username/key exists.
  const invalid = () => res.status(400).json({ error: 'Neplatn? u?ivatelsk? jm?no nebo obnovovac? kl??' });
  if (!user || !user.recovery_key_hash) return invalid();
  if (!bcrypt.compareSync(keyNorm, user.recovery_key_hash)) return invalid();

  db.prepare("UPDATE users SET password_hash = ?, recovery_key_hash = NULL, recovery_key_created_at = NULL, token_version = COALESCE(token_version,0) + 1 WHERE id = ?")
    .run(bcrypt.hashSync(String(newPassword), 10), user.id);
  res.json({ ok: true, message: 'Heslo bylo zm?n?no. P?ihlas se a vygeneruj si nov? obnovovac? kl??.' });
});

router.get('/users', requireAuth, requireAdmin, (req, res) => {
  const rows = db.prepare('SELECT id, username, role, created_at FROM users ORDER BY username').all();
  res.json(rows);
});

router.patch('/users/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'U?ivatel nenalezen' });
  const { role, password, username } = req.body || {};
  if (username !== undefined && username !== null && String(username).trim() !== '' && String(username).trim() !== user.username) {
    const name = String(username).toLowerCase().trim();
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(name);
    if (existing && existing.id !== id) return res.status(409).json({ error: 'Toto u?ivatelsk? jm?no u? pou??v? jin? ??et' });
    db.prepare('UPDATE users SET username = ? WHERE id = ?').run(name, id);
  }
  if (role && role !== user.role) {
    if (user.role === 'admin' && role !== 'admin') {
      const admins = db.prepare('SELECT COUNT(*) AS c FROM users WHERE role = ?').get('admin').c;
      if (admins <= 1) return res.status(400).json({ error: 'Nelze odebrat admina, je posledn?' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
  }
  if (password) {
    if (String(password).length < 4) return res.status(400).json({ error: 'Heslo mus? m?t alespo? 4 znaky' });
    // Admin-set password also invalidates existing sessions for that user.
    db.prepare("UPDATE users SET password_hash = ?, token_version = COALESCE(token_version,0) + 1 WHERE id = ?")
      .run(bcrypt.hashSync(String(password), 10), id);
  }
  res.json(publicUser(db.prepare('SELECT id, username, role, created_at FROM users WHERE id = ?').get(id)));
});

router.delete('/users/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ error: 'Nelze smazat s?m sebe' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'U?ivatel nenalezen' });
  if (user.role === 'admin') {
    const admins = db.prepare('SELECT COUNT(*) AS c FROM users WHERE role = ?').get('admin').c;
    if (admins <= 1) return res.status(400).json({ error: 'Nelze smazat posledn?ho admina' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

function publicUser(u) {
  return { id: u.id, username: u.username, role: u.role, created_at: u.created_at };
}

module.exports = router;
