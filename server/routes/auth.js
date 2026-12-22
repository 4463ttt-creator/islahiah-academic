import { Router } from 'express';
import db from '../db.js';
import {
  SESSION_COOKIE,
  createSession,
  deleteSession,
  hashPassword,
  requireAuth,
  verifyPassword,
} from '../auth.js';
import { scheduleSyncToSheet } from '../sheetStore.js';

const router = Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });
  }

  const loginId = String(username)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .toLowerCase();

  const user = db
    .prepare(
      `SELECT * FROM users
       WHERE LOWER(username) = ? OR (email != '' AND LOWER(email) = ?) OR (role = 'admin' AND ? = 'admin')
       LIMIT 1`
    )
    .get(loginId, loginId, loginId);

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }

  if (!user.active) {
    return res.status(403).json({ error: 'บัญชีนี้ถูกปิดการใช้งาน กรุณาติดต่อแอดมินวิชาการ' });
  }

  const { token, expiresAt } = createSession(user.id);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    expires: new Date(expiresAt),
  });

  const { password_hash, ...safeUser } = user;
  res.json({ user: safeUser });
});

router.post('/logout', (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE];
  deleteSession(token);
  res.clearCookie(SESSION_COOKIE);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
  }

  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!row || !verifyPassword(String(currentPassword), row.password_hash)) {
    return res.status(400).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(String(newPassword)),
    req.user.id
  );
  scheduleSyncToSheet();
  res.json({ ok: true });
});

export default router;
