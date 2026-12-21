import { Router } from 'express';
import db from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { scheduleSyncToSheet } from '../sheetStore.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  if (req.user.role === 'admin') {
    const tasks = db
      .prepare(
        `SELECT t.*,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1) AS total_assigned,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1 AND s.status = 'approved') AS approved_count,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1 AND s.status = 'submitted') AS submitted_count,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1 AND s.status = 'revision') AS revision_count,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1 AND s.status = 'in_progress') AS in_progress_count,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1 AND s.status = 'pending') AS pending_count
         FROM academic_tasks t
         ORDER BY t.due_date ASC, t.id DESC`
      )
      .all();
    return res.json({ tasks });
  }

  // Teacher view: only tasks assigned to this teacher
  const tasks = db
    .prepare(
      `SELECT t.*,
        s.id AS submission_id,
        s.status AS my_status,
        s.submission_url AS my_submission_url,
        s.teacher_note AS my_teacher_note,
        s.admin_feedback AS my_admin_feedback,
        s.submitted_at AS my_submitted_at,
        s.reviewed_at AS my_reviewed_at
       FROM submissions s
       JOIN academic_tasks t ON t.id = s.task_id
       WHERE s.teacher_id = ?
       ORDER BY t.due_date ASC, t.id DESC`
    )
    .all(req.user.id);
  res.json({ tasks });
});

router.get('/:id/submissions', requireAuth, requireAdmin, (req, res) => {
  const taskId = Number(req.params.id);
  const task = db.prepare('SELECT * FROM academic_tasks WHERE id = ?').get(taskId);
  if (!task) {
    return res.status(404).json({ error: 'ไม่พบรายการงานวิชาการ' });
  }

  const submissions = db
    .prepare(
      `SELECT s.*, u.full_name, u.username, u.subject_group, u.position
       FROM submissions s
       JOIN users u ON u.id = s.teacher_id
       WHERE s.task_id = ? AND u.active = 1
       ORDER BY
         CASE s.status
           WHEN 'submitted' THEN 1
           WHEN 'revision' THEN 2
           WHEN 'in_progress' THEN 3
           WHEN 'pending' THEN 4
           WHEN 'approved' THEN 5
         END,
         u.subject_group, u.full_name`
    )
    .all(taskId);

  res.json({ task, submissions });
});

router.post('/', requireAuth, requireAdmin, (req, res) => {
  const {
    title,
    description = '',
    category,
    academic_term = '2/2569',
    due_date,
    priority = 'normal',
    target_group = 'ALL',
    reference_url = '',
  } = req.body || {};

  if (!title || !category || !due_date) {
    return res.status(400).json({ error: 'กรุณากรอกชื่องาน หมวดหมู่ และวันกำหนดส่งให้ครบ' });
  }

  const safePriority = ['high', 'normal', 'low'].includes(priority) ? priority : 'normal';
  const result = db
    .prepare(
      `INSERT INTO academic_tasks (title, description, category, academic_term, due_date, priority, target_group, reference_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(title).trim(),
      String(description).trim(),
      String(category).trim(),
      String(academic_term).trim() || '2/2569',
      String(due_date).trim(),
      safePriority,
      String(target_group).trim() || 'ALL',
      String(reference_url).trim(),
      req.user.id
    );

  const taskId = Number(result.lastInsertRowid);

  // Assign to matching active teachers
  const teachers =
    target_group === 'ALL'
      ? db.prepare(`SELECT id FROM users WHERE role = 'teacher' AND active = 1`).all()
      : db
          .prepare(`SELECT id FROM users WHERE role = 'teacher' AND active = 1 AND subject_group = ?`)
          .all(String(target_group).trim());

  const insertSub = db.prepare(
    `INSERT OR IGNORE INTO submissions (task_id, teacher_id, status) VALUES (?, ?, 'pending')`
  );
  for (const t of teachers) {
    insertSub.run(taskId, t.id);
  }

  const created = db.prepare('SELECT * FROM academic_tasks WHERE id = ?').get(taskId);
  scheduleSyncToSheet();
  res.status(201).json({ task: created, assignedCount: teachers.length });
});

router.put('/:id', requireAuth, requireAdmin, (req, res) => {
  const taskId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM academic_tasks WHERE id = ?').get(taskId);
  if (!existing) {
    return res.status(404).json({ error: 'ไม่พบรายการงานวิชาการ' });
  }

  const { title, description, category, academic_term, due_date, priority, reference_url } =
    req.body || {};

  db.prepare(
    `UPDATE academic_tasks
     SET title = ?, description = ?, category = ?, academic_term = ?, due_date = ?, priority = ?, reference_url = ?
     WHERE id = ?`
  ).run(
    title !== undefined ? String(title).trim() : existing.title,
    description !== undefined ? String(description).trim() : existing.description,
    category !== undefined ? String(category).trim() : existing.category,
    academic_term !== undefined ? String(academic_term).trim() : existing.academic_term,
    due_date !== undefined ? String(due_date).trim() : existing.due_date,
    priority !== undefined && ['high', 'normal', 'low'].includes(priority)
      ? priority
      : existing.priority,
    reference_url !== undefined ? String(reference_url).trim() : existing.reference_url,
    taskId
  );

  const updated = db.prepare('SELECT * FROM academic_tasks WHERE id = ?').get(taskId);
  scheduleSyncToSheet();
  res.json({ task: updated });
});

router.delete('/:id', requireAuth, requireAdmin, (req, res) => {
  const taskId = Number(req.params.id);
  db.prepare('DELETE FROM academic_tasks WHERE id = ?').run(taskId);
  scheduleSyncToSheet();
  res.json({ ok: true });
});

// Teacher updates their own submission
router.put('/:id/my-submission', requireAuth, (req, res) => {
  const taskId = Number(req.params.id);
  const sub = db
    .prepare('SELECT * FROM submissions WHERE task_id = ? AND teacher_id = ?')
    .get(taskId, req.user.id);

  if (!sub) {
    return res.status(404).json({ error: 'ไม่พบรายการงานที่มอบหมายให้คุณ' });
  }

  const { status, submission_url = '', teacher_note = '' } = req.body || {};
  const allowedTeacherStatuses = ['pending', 'in_progress', 'submitted'];
  const nextStatus = allowedTeacherStatuses.includes(status) ? status : 'submitted';
  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE submissions
     SET status = ?, submission_url = ?, teacher_note = ?,
         submitted_at = CASE WHEN ? = 'submitted' THEN ? ELSE submitted_at END,
         updated_at = ?
     WHERE id = ?`
  ).run(
    nextStatus,
    String(submission_url).trim(),
    String(teacher_note).trim(),
    nextStatus,
    nowIso,
    nowIso,
    sub.id
  );

  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(sub.id);
  scheduleSyncToSheet();
  res.json({ submission: updated });
});

// Admin reviews a teacher's submission
router.put('/submissions/:subId/review', requireAuth, requireAdmin, (req, res) => {
  const subId = Number(req.params.subId);
  const sub = db.prepare('SELECT * FROM submissions WHERE id = ?').get(subId);
  if (!sub) {
    return res.status(404).json({ error: 'ไม่พบข้อมูลการส่งงาน' });
  }

  const { status, admin_feedback = '' } = req.body || {};
  const validStatuses = ['pending', 'in_progress', 'submitted', 'revision', 'approved'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ error: 'สถานะไม่ถูกต้อง' });
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE submissions
     SET status = ?, admin_feedback = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(status, String(admin_feedback).trim(), nowIso, nowIso, subId);

  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(subId);
  scheduleSyncToSheet();
  res.json({ submission: updated });
});

export default router;
