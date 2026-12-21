import db from './db.js';

let syncTimer = null;

export function getSheetWebhookUrl() {
  if (process.env.GOOGLE_SHEET_DB_URL && process.env.GOOGLE_SHEET_DB_URL.trim().startsWith('https://')) {
    return process.env.GOOGLE_SHEET_DB_URL.trim();
  }
  try {
    const row = db
      .prepare("SELECT value FROM app_settings WHERE key = 'google_webhook_url'")
      .get();
    if (row && row.value && row.value.startsWith('https://')) {
      return row.value.trim();
    }
  } catch {
    // app_settings may not exist yet on first import
  }
  return '';
}

function buildPayload() {
  const usersFull = db.prepare('SELECT * FROM users ORDER BY id ASC').all();
  const teachers = usersFull.map(({ password_hash, ...rest }) => rest);

  const tasks = db
    .prepare(
      `SELECT id, title, description, category, academic_term, due_date, priority, target_group, reference_url, created_by, created_at
       FROM academic_tasks ORDER BY id ASC`
    )
    .all();

  const submissionsRaw = db.prepare('SELECT * FROM submissions ORDER BY id ASC').all();
  const submissions = db
    .prepare(
      `SELECT s.id, t.academic_term, t.category, t.title AS task_title, t.due_date,
        u.full_name AS teacher_name, u.subject_group,
        s.status, s.submission_url, s.teacher_note, s.admin_feedback, s.submitted_at, s.reviewed_at
       FROM submissions s
       JOIN academic_tasks t ON t.id = s.task_id
       JOIN users u ON u.id = s.teacher_id
       WHERE u.active = 1
       ORDER BY t.due_date ASC, u.subject_group ASC, u.full_name ASC`
    )
    .all();

  const announcements = db
    .prepare('SELECT id, title, content, pinned, created_by, created_at FROM announcements ORDER BY id ASC')
    .all();

  let holidays = [];
  try {
    holidays = db
      .prepare('SELECT id, holiday_date, reason, created_at FROM school_holidays ORDER BY holiday_date DESC')
      .all();
  } catch {
    holidays = [];
  }

  return {
    syncedAt: new Date().toISOString(),
    teachers,
    tasks,
    submissions,
    announcements,
    holidays,
    backup: {
      users: usersFull,
      tasks,
      submissions: submissionsRaw,
      announcements,
      holidays,
    },
  };
}

export async function pushAllToSheet(overrideUrl = '') {
  const url = (overrideUrl || getSheetWebhookUrl()).trim();
  if (!url || !url.startsWith('https://')) {
    return { skipped: true };
  }

  const payload = buildPayload();
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Google Sheet ตอบกลับผิดพลาด (${resp.status}): ${text.slice(0, 150)}`);
  }

  try {
    db.prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ('google_last_synced_at', ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    ).run(payload.syncedAt);
  } catch {
    // ignore if settings table not initialized yet
  }

  return {
    ok: true,
    syncedAt: payload.syncedAt,
    counts: {
      teachers: payload.teachers.length,
      tasks: payload.tasks.length,
      submissions: payload.submissions.length,
      announcements: payload.announcements.length,
      holidays: payload.holidays.length,
    },
  };
}

export function scheduleSyncToSheet() {
  const url = getSheetWebhookUrl();
  if (!url) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    pushAllToSheet(url).catch((err) => {
      console.error('[SheetStore] Auto-sync failed:', err instanceof Error ? err.message : err);
    });
  }, 1500);
}

export async function restoreFromSheetIfConfigured() {
  const url = getSheetWebhookUrl();
  if (!url) return false;

  try {
    const sep = url.includes('?') ? '&' : '?';
    const resp = await fetch(`${url}${sep}action=load`, { redirect: 'follow' });
    if (!resp.ok) return false;
    const data = await resp.json().catch(() => null);
    const backup = data?.backup;
    if (!backup || !Array.isArray(backup.users) || backup.users.length === 0) {
      return false;
    }

    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      db.exec('DELETE FROM submissions; DELETE FROM academic_tasks; DELETE FROM announcements; DELETE FROM users;');
      try {
        db.exec('DELETE FROM school_holidays;');
      } catch {
        // table might not exist yet
      }

      const insUser = db.prepare(
        `INSERT INTO users (id, username, password_hash, full_name, role, subject_group, position, email, phone, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const u of backup.users) {
        insUser.run(
          u.id,
          u.username,
          u.password_hash,
          u.full_name,
          u.role,
          u.subject_group,
          u.position || 'ครูผู้สอน',
          u.email || '',
          u.phone || '',
          u.active ?? 1,
          u.created_at || new Date().toISOString()
        );
      }

      const insTask = db.prepare(
        `INSERT INTO academic_tasks (id, title, description, category, academic_term, due_date, priority, target_group, reference_url, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const t of backup.tasks || []) {
        insTask.run(
          t.id,
          t.title,
          t.description || '',
          t.category,
          t.academic_term || '2/2569',
          t.due_date,
          t.priority || 'normal',
          t.target_group || 'ALL',
          t.reference_url || '',
          t.created_by ?? null,
          t.created_at || new Date().toISOString()
        );
      }

      const insSub = db.prepare(
        `INSERT INTO submissions (id, task_id, teacher_id, status, submission_url, teacher_note, admin_feedback, submitted_at, reviewed_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of backup.submissions || []) {
        insSub.run(
          s.id,
          s.task_id,
          s.teacher_id,
          s.status || 'pending',
          s.submission_url || '',
          s.teacher_note || '',
          s.admin_feedback || '',
          s.submitted_at ?? null,
          s.reviewed_at ?? null,
          s.updated_at || new Date().toISOString()
        );
      }

      const insAnn = db.prepare(
        `INSERT INTO announcements (id, title, content, pinned, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const a of backup.announcements || []) {
        insAnn.run(
          a.id,
          a.title,
          a.content,
          a.pinned ?? 0,
          a.created_by ?? null,
          a.created_at || new Date().toISOString()
        );
      }

      if (Array.isArray(backup.holidays) && backup.holidays.length > 0) {
        try {
          const insHol = db.prepare(
            `INSERT OR REPLACE INTO school_holidays (id, holiday_date, reason, created_at)
             VALUES (?, ?, ?, ?)`
          );
          for (const h of backup.holidays) {
            insHol.run(h.id, h.holiday_date, h.reason, h.created_at || new Date().toISOString());
          }
        } catch {
          // ignore if table not ready
        }
      }
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }

    console.log(`[SheetStore] Restored ${backup.users.length} users & ${(backup.tasks || []).length} tasks from Google Sheet.`);
    return true;
  } catch (err) {
    console.error('[SheetStore] Restore failed:', err instanceof Error ? err.message : err);
    return false;
  }
}
