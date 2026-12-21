import { Router } from 'express';
import db from '../db.js';
import { hashPassword, requireAdmin, requireAuth } from '../auth.js';
import { scheduleSyncToSheet } from '../sheetStore.js';

const router = Router();

router.get('/', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.role, u.subject_group, u.position, u.email, u.phone, u.active, u.created_at,
        (SELECT COUNT(*) FROM submissions s WHERE s.teacher_id = u.id) AS total_tasks,
        (SELECT COUNT(*) FROM submissions s WHERE s.teacher_id = u.id AND s.status = 'approved') AS approved_tasks,
        (SELECT COUNT(*) FROM submissions s WHERE s.teacher_id = u.id AND s.status = 'submitted') AS submitted_tasks,
        (SELECT COUNT(*) FROM submissions s WHERE s.teacher_id = u.id AND s.status IN ('pending', 'in_progress', 'revision')) AS pending_tasks
       FROM users u
       ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END, u.subject_group, u.full_name`
    )
    .all();
  res.json({ teachers: rows });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const {
    username,
    password,
    full_name,
    role = 'teacher',
    subject_group,
    position = 'ครูผู้สอน',
    email = '',
    phone = '',
  } = req.body || {};

  if (!username || !password || !full_name || !subject_group) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้ รหัสผ่าน ชื่อ-สกุล และกลุ่มสาระฯ ให้ครบ' });
  }

  const cleanUsername = String(username).trim().toLowerCase();
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUsername);
  if (exists) {
    return res.status(409).json({ error: 'ชื่อผู้ใช้นี้มีอยู่ในระบบแล้ว' });
  }

  const safeRole = role === 'admin' ? 'admin' : 'teacher';
  const result = db
    .prepare(
      `INSERT INTO users (username, password_hash, full_name, role, subject_group, position, email, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanUsername,
      hashPassword(String(password)),
      String(full_name).trim(),
      safeRole,
      String(subject_group).trim(),
      String(position).trim() || 'ครูผู้สอน',
      String(email).trim(),
      String(phone).trim()
    );

  const newUserId = Number(result.lastInsertRowid);

  // Auto-assign existing matching tasks to new teacher
  if (safeRole === 'teacher') {
    const matchingTasks = db
      .prepare(`SELECT id FROM academic_tasks WHERE target_group = 'ALL' OR target_group = ?`)
      .all(String(subject_group).trim());

    const insertSub = db.prepare(
      `INSERT OR IGNORE INTO submissions (task_id, teacher_id, status) VALUES (?, ?, 'pending')`
    );
    for (const t of matchingTasks) {
      insertSub.run(t.id, newUserId);
    }
  }

  const created = db
    .prepare(
      'SELECT id, username, full_name, role, subject_group, position, email, phone, active, created_at FROM users WHERE id = ?'
    )
    .get(newUserId);
  scheduleSyncToSheet();
  res.status(201).json({ teacher: created });
});

router.put('/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'ไม่พบข้อมูลผู้ใช้' });
  }

  const { full_name, subject_group, position, email, phone, active, role } = req.body || {};

  if (id === req.user.id && active === 0) {
    return res.status(400).json({ error: 'ไม่สามารถปิดการใช้งานบัญชีแอดมินของตัวเองได้' });
  }

  db.prepare(
    `UPDATE users
     SET full_name = ?, subject_group = ?, position = ?, email = ?, phone = ?, active = ?, role = ?
     WHERE id = ?`
  ).run(
    full_name !== undefined ? String(full_name).trim() : existing.full_name,
    subject_group !== undefined ? String(subject_group).trim() : existing.subject_group,
    position !== undefined ? String(position).trim() : existing.position,
    email !== undefined ? String(email).trim() : existing.email,
    phone !== undefined ? String(phone).trim() : existing.phone,
    active !== undefined ? (active ? 1 : 0) : existing.active,
    role !== undefined && (role === 'admin' || role === 'teacher') ? role : existing.role,
    id
  );

  const updated = db
    .prepare(
      'SELECT id, username, full_name, role, subject_group, position, email, phone, active, created_at FROM users WHERE id = ?'
    )
    .get(id);
  scheduleSyncToSheet();
  res.json({ teacher: updated });
});

router.post('/:id/reset-password', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const { newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'ไม่พบข้อมูลผู้ใช้' });
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(String(newPassword)),
    id
  );
  scheduleSyncToSheet();
  res.json({ ok: true });
});

router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) {
    return res.status(400).json({ error: 'ไม่สามารถลบบัญชีของตัวเองได้' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  scheduleSyncToSheet();
  res.json({ ok: true });
});

export default router;
