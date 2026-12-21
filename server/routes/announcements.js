import { Router } from 'express';
import db from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { scheduleSyncToSheet } from '../sheetStore.js';

const router = Router();

router.get('/', requireAuth, (_req, res) => {
  const announcements = db
    .prepare(
      `SELECT a.*, u.full_name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       ORDER BY a.pinned DESC, a.created_at DESC`
    )
    .all();
  res.json({ announcements });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const { title, content, pinned = false } = req.body || {};
  if (!title || !content) {
    return res.status(400).json({ error: 'กรุณากรอกหัวข้อและรายละเอียดประกาศ' });
  }

  const result = db
    .prepare(
      `INSERT INTO announcements (title, content, pinned, created_by)
       VALUES (?, ?, ?, ?)`
    )
    .run(String(title).trim(), String(content).trim(), pinned ? 1 : 0, req.user.id);

  const created = db
    .prepare(
      `SELECT a.*, u.full_name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       WHERE a.id = ?`
    )
    .get(Number(result.lastInsertRowid));
  scheduleSyncToSheet();
  res.status(201).json({ announcement: created });
});

router.put('/:id', requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'ไม่พบประกาศ' });
  }

  const { title, content, pinned } = req.body || {};
  db.prepare(`UPDATE announcements SET title = ?, content = ?, pinned = ? WHERE id = ?`).run(
    title !== undefined ? String(title).trim() : existing.title,
    content !== undefined ? String(content).trim() : existing.content,
    pinned !== undefined ? (pinned ? 1 : 0) : existing.pinned,
    id
  );

  const updated = db
    .prepare(
      `SELECT a.*, u.full_name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       WHERE a.id = ?`
    )
    .get(id);
  scheduleSyncToSheet();
  res.json({ announcement: updated });
});

router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
  db.prepare('DELETE FROM announcements WHERE id = ?').run(Number(req.params.id));
  scheduleSyncToSheet();
  res.json({ ok: true });
});

export default router;
