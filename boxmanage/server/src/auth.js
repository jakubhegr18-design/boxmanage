const jwt = require('jsonwebtoken');
const { jwtSecret, db } = require('./db');

function signToken(user) {
  const fresh = db.prepare('SELECT token_version FROM users WHERE id = ?').get(user.id);
  const ver = Number(fresh?.token_version || 0);
  return jwt.sign({ id: user.id, username: user.username, role: user.role, ver }, jwtSecret, { expiresIn: '30d' });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const payload = jwt.verify(token, jwtSecret);
    const user = db.prepare('SELECT id, username, role, created_at, token_version FROM users WHERE id = ?').get(payload.id);
    if (!user) return res.status(401).json({ error: 'User no longer exists' });
    const tokenVer = Number(payload.ver || 0);
    const dbVer = Number(user.token_version || 0);
    if (tokenVer !== dbVer) return res.status(401).json({ error: 'Invalid or expired token' });
    req.user = { id: user.id, username: user.username, role: user.role, created_at: user.created_at };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin required' });
  next();
}

module.exports = { signToken, requireAuth, requireAdmin };
