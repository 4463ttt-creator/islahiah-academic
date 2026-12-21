import { Router } from 'express';
import db from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';

const router = Router();

router.get('/dashboard', requireAuth, (req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  if (req.user.role === 'admin') {
    const totals = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM academic_tasks) AS total_tasks,
          (SELECT COUNT(*) FROM users WHERE role = 'teacher' AND active = 1) AS total_teachers,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE u.active = 1) AS total_submissions,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE u.active = 1 AND s.status = 'approved') AS approved_count,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE u.active = 1 AND s.status = 'submitted') AS waiting_review_count,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE u.active = 1 AND s.status = 'revision') AS revision_count,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE u.active = 1 AND s.status IN ('pending', 'in_progress')) AS pending_count`
      )
      .get();

    const byGroup = db
      .prepare(
        `SELECT u.subject_group,
          COUNT(s.id) AS total,
          SUM(CASE WHEN s.status = 'approved' THEN 1 ELSE 0 END) AS approved,
          SUM(CASE WHEN s.status = 'submitted' THEN 1 ELSE 0 END) AS submitted,
          SUM(CASE WHEN s.status IN ('pending', 'in_progress', 'revision') THEN 1 ELSE 0 END) AS remaining
         FROM users u
         LEFT JOIN submissions s ON s.teacher_id = u.id
         WHERE u.role = 'teacher' AND u.active = 1
         GROUP BY u.subject_group
         ORDER BY u.subject_group`
      )
      .all();

    const reviewQueue = db
      .prepare(
        `SELECT s.id, s.task_id, s.teacher_id, s.status, s.submission_url, s.teacher_note, s.submitted_at,
          t.title AS task_title, t.category, t.due_date,
          u.full_name AS teacher_name, u.subject_group
         FROM submissions s
         JOIN academic_tasks t ON t.id = s.task_id
         JOIN users u ON u.id = s.teacher_id
         WHERE s.status = 'submitted' AND u.active = 1
         ORDER BY s.submitted_at ASC
         LIMIT 10`
      )
      .all();

    const upcomingTasks = db
      .prepare(
        `SELECT t.*,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1) AS total_assigned,
          (SELECT COUNT(*) FROM submissions s JOIN users u ON u.id = s.teacher_id WHERE s.task_id = t.id AND u.active = 1 AND s.status = 'approved') AS approved_count
         FROM academic_tasks t
         WHERE t.due_date >= ?
         ORDER BY t.due_date ASC
         LIMIT 5`
      )
      .all(today);

    const announcements = db
      .prepare(
        `SELECT a.*, u.full_name AS author_name
         FROM announcements a
         LEFT JOIN users u ON u.id = a.created_by
         ORDER BY a.pinned DESC, a.created_at DESC
         LIMIT 3`
      )
      .all();

    return res.json({
      role: 'admin',
      totals,
      byGroup,
      reviewQueue,
      upcomingTasks,
      announcements,
    });
  }

  // Teacher dashboard
  const totals = db
    .prepare(
      `SELECT
        COUNT(*) AS total_assigned,
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_count,
        SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) AS submitted_count,
        SUM(CASE WHEN status = 'revision' THEN 1 ELSE 0 END) AS revision_count,
        SUM(CASE WHEN status IN ('pending', 'in_progress') THEN 1 ELSE 0 END) AS pending_count
       FROM submissions
       WHERE teacher_id = ?`
    )
    .get(req.user.id);

  const myTasks = db
    .prepare(
      `SELECT t.*, s.id AS submission_id, s.status AS my_status, s.submission_url AS my_submission_url,
        s.teacher_note AS my_teacher_note, s.admin_feedback AS my_admin_feedback
       FROM submissions s
       JOIN academic_tasks t ON t.id = s.task_id
       WHERE s.teacher_id = ?
       ORDER BY
         CASE WHEN s.status = 'revision' THEN 0 WHEN s.status IN ('pending', 'in_progress') THEN 1 ELSE 2 END,
         t.due_date ASC`
    )
    .all(req.user.id);

  const announcements = db
    .prepare(
      `SELECT a.*, u.full_name AS author_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       ORDER BY a.pinned DESC, a.created_at DESC
       LIMIT 3`
    )
    .all();

  res.json({
    role: 'teacher',
    totals,
    myTasks,
    announcements,
  });
});

router.get('/matrix', requireAuth, requireAdmin, (_req, res) => {
  const teachers = db
    .prepare(
      `SELECT id, username, full_name, subject_group, position
       FROM users
       WHERE role = 'teacher' AND active = 1
       ORDER BY subject_group, full_name`
    )
    .all();

  const tasks = db
    .prepare(
      `SELECT id, title, category, due_date, priority, target_group, academic_term
       FROM academic_tasks
       ORDER BY due_date ASC, id ASC`
    )
    .all();

  const submissions = db
    .prepare(
      `SELECT id, task_id, teacher_id, status, submission_url, teacher_note, admin_feedback, submitted_at, reviewed_at
       FROM submissions`
    )
    .all();

  res.json({ teachers, tasks, submissions });
});

router.get('/export/csv', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT t.academic_term, t.category, t.title, t.due_date,
        u.full_name, u.subject_group, u.position,
        s.status, s.submission_url, s.teacher_note, s.admin_feedback, s.submitted_at
       FROM submissions s
       JOIN academic_tasks t ON t.id = s.task_id
       JOIN users u ON u.id = s.teacher_id
       WHERE u.active = 1
       ORDER BY t.due_date ASC, u.subject_group ASC, u.full_name ASC`
    )
    .all();

  const statusLabels = {
    pending: 'ยังไม่ส่ง',
    in_progress: 'กำลังดำเนินการ',
    submitted: 'ส่งแล้ว (รอตรวจ)',
    revision: 'ขอแก้ไข',
    approved: 'ตรวจผ่านแล้ว',
  };

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'ภาคเรียน',
    'หมวดหมู่',
    'ชื่องานวิชาการ',
    'กำหนดส่ง',
    'ชื่อครูผู้สอน',
    'กลุ่มสาระการเรียนรู้',
    'ตำแหน่ง',
    'สถานะ',
    'ลิงก์ไฟล์งาน',
    'หมายเหตุจากครู',
    'ข้อเสนอแนะจากวิชาการ',
    'วันที่ส่งงาน',
  ];

  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.academic_term,
        r.category,
        r.title,
        r.due_date,
        r.full_name,
        r.subject_group,
        r.position,
        statusLabels[r.status] || r.status,
        r.submission_url,
        r.teacher_note,
        r.admin_feedback,
        r.submitted_at ? r.submitted_at.slice(0, 10) : '',
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  // UTF-8 BOM for Thai Excel compatibility
  const csvContent = '\uFEFF' + lines.join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="academic-tracker-report.csv"');
  res.send(csvContent);
});

export default router;
