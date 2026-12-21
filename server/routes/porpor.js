import { Router } from 'express';
import db from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { PORPOR_SHEETS } from '../porporSheets.js';

const router = Router();

db.exec(`
  CREATE TABLE IF NOT EXISTS porpor_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sheet_id TEXT UNIQUE NOT NULL,
    file_name TEXT NOT NULL,
    room_name TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    teacher_name TEXT DEFAULT '',
    term TEXT NOT NULL DEFAULT '1/2569',
    status TEXT NOT NULL DEFAULT 'unknown',
    total_students INTEGER NOT NULL DEFAULT 0,
    passed_count INTEGER NOT NULL DEFAULT 0,
    grade_0_count INTEGER NOT NULL DEFAULT 0,
    grade_r_count INTEGER NOT NULL DEFAULT 0,
    grade_ms_count INTEGER NOT NULL DEFAULT 0,
    char_evaluated INTEGER NOT NULL DEFAULT 0,
    read_evaluated INTEGER NOT NULL DEFAULT 0,
    last_checked_at TEXT,
    error_msg TEXT DEFAULT ''
  );
`);

function findTeacherForRoomSubject(roomName, subjectName) {
  try {
    const slots = db
      .prepare('SELECT DISTINCT teacher_short, teacher_full, subject FROM timetable_slots WHERE room_name = ?')
      .all(roomName);
    const cleanSub = subjectName.replace(/\s+/g, '').toLowerCase();
    for (const s of slots) {
      const ttSub = s.subject.replace(/\s+/g, '').toLowerCase();
      if (
        cleanSub.includes(ttSub) ||
        ttSub.includes(cleanSub) ||
        (cleanSub.includes('ไทย') && ttSub.includes('ไทย')) ||
        (cleanSub.includes('อังกฤษ') && ttSub.includes('อังกฤษ')) ||
        (cleanSub.includes('คณิต') && cleanSub.includes('เพิ่มเติม') && ttSub.includes('เพิ่มเติม')) ||
        (cleanSub.includes('คณิต') && !cleanSub.includes('เพิ่มเติม') && ttSub === 'คณิตศาสตร์') ||
        (cleanSub.includes('สุข') && ttSub.includes('สุข')) ||
        (cleanSub.includes('ศิลป') && ttSub.includes('ศิลป')) ||
        (cleanSub.includes('ประวัติ') && ttSub.includes('ประวัติ')) ||
        (cleanSub.includes('สังคม') && ttSub.includes('สังคม')) ||
        (cleanSub.includes('การงาน') && ttSub.includes('การงาน')) ||
        (cleanSub.includes('โครงงาน') && ttSub.includes('โครงงาน')) ||
        (cleanSub.includes('วิทย') && !cleanSub.includes('โครงงาน') && ttSub.includes('วิทย'))
      ) {
        return `${s.teacher_short} (${s.teacher_full})`;
      }
    }
  } catch {
    // timetable_slots may not exist yet
  }
  return '';
}

function seedPorPorFiles() {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM porpor_files').get();
  if (existing.cnt > 0) return;
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO porpor_files (sheet_id, file_name, room_name, subject_name, teacher_name, term)
     VALUES (?, ?, ?, ?, ?, '1/2569')`
  );
  for (const item of PORPOR_SHEETS) {
    const teacher = findTeacherForRoomSubject(item.room, item.subject);
    stmt.run(item.id, item.name, item.room, item.subject, teacher);
  }
}

seedPorPorFiles();

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}

function toInt(v) {
  const n = parseInt(String(v || '').replace(/[^\d-]/g, ''), 10);
  return Number.isNaN(n) ? 0 : n;
}

async function checkSinglePorPor(file) {
  const url = `https://docs.google.com/spreadsheets/d/${file.sheet_id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent('ปก')}`;
  const resp = await fetch(url, { redirect: 'follow' });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} (ไฟล์อาจยังไม่ได้เปิดแชร์แบบทุกคนที่มีลิงก์อ่านได้)`);
  }
  const text = (await resp.text()).replace(/^\uFEFF/, '');
  if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
    throw new Error('ไฟล์ยังไม่ได้เปิดแชร์แบบ "ทุกคนที่มีลิงก์อ่านได้"');
  }

  const rows = parseCsv(text);

  let totalStudents = 0;
  let passedCount = 0;
  let grade0 = 0;
  let gradeR = 0;
  let gradeMs = 0;
  let charEvaluated = 0;
  let readEvaluated = 0;
  let teacherFromCover = '';

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const joined = r.join(' ');

    // Detect teacher name on cover if filled
    const tIdx = r.findIndex((c) => c === 'ครูผู้สอน');
    if (tIdx >= 0) {
      const nextVal = r.slice(tIdx + 1).find((c) => c && !c.includes('ลงชื่อ') && !c.includes('…'));
      if (nextVal) teacherFromCover = nextVal;
    }

    // Detect grade header row: ["ทั้งหมด", "4", "3.5", "3", "2.5", "2", "1.5", "1", "0", "ร", "", "มส"]
    if (r[0]?.includes('ทั้งหมด') && r.includes('3.5') && r.includes('2.5')) {
      const dataRow = rows[i + 1] || [];
      totalStudents = toInt(dataRow[0]);
      const idx4 = r.indexOf('4');
      const idx35 = r.indexOf('3.5');
      const idx3 = r.indexOf('3');
      const idx25 = r.indexOf('2.5');
      const idx2 = r.indexOf('2');
      const idx15 = r.indexOf('1.5');
      const idx1 = r.indexOf('1');
      const idx0 = r.indexOf('0');
      const idxR = r.indexOf('ร');
      const idxMs = r.findIndex((c) => c.includes('มส'));

      passedCount =
        (idx4 >= 0 ? toInt(dataRow[idx4]) : 0) +
        (idx35 >= 0 ? toInt(dataRow[idx35]) : 0) +
        (idx3 >= 0 ? toInt(dataRow[idx3]) : 0) +
        (idx25 >= 0 ? toInt(dataRow[idx25]) : 0) +
        (idx2 >= 0 ? toInt(dataRow[idx2]) : 0) +
        (idx15 >= 0 ? toInt(dataRow[idx15]) : 0) +
        (idx1 >= 0 ? toInt(dataRow[idx1]) : 0);

      grade0 = idx0 >= 0 ? toInt(dataRow[idx0]) : 0;
      gradeR = idxR >= 0 ? toInt(dataRow[idxR]) : 0;
      gradeMs = idxMs >= 0 ? toInt(dataRow[idxMs]) : 0;
    }

    // Detect character & reading evaluation header row: ["ทั้งหมด", "ดีเยี่ยม", ..., "ดี", ...]
    if (r[0]?.includes('ทั้งหมด') && joined.includes('ดีเยี่ยม') && joined.includes('ผ่านเกณฑ์')) {
      const dataRow = rows[i + 1] || [];
      if (!totalStudents) totalStudents = toInt(dataRow[0]);
      // First 4 groups = คุณลักษณะอันพึงประสงค์ (cols 1..8), rest = อ่าน คิดวิเคราะห์ (cols 9..)
      const nums = dataRow.slice(1).map((c) => (c === '' ? null : toInt(c)));
      const nonNull = nums.filter((n) => n !== null);
      if (nonNull.length >= 4) {
        charEvaluated = nonNull.slice(0, 4).reduce((a, b) => a + b, 0);
      }
      if (nonNull.length >= 6) {
        readEvaluated = nonNull.slice(4).reduce((a, b) => a + b, 0);
      }
    }
  }

  const gradedTotal = passedCount + grade0 + gradeR + gradeMs;
  let status = 'not_started';
  if (totalStudents > 0 && passedCount > 0 && gradedTotal >= totalStudents && charEvaluated >= totalStudents) {
    status = 'completed';
  } else if (passedCount > 0 || charEvaluated > 0 || readEvaluated > 0) {
    status = 'in_progress';
  }

  const finalTeacher =
    teacherFromCover || file.teacher_name || findTeacherForRoomSubject(file.room_name, file.subject_name);
  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE porpor_files
     SET status = ?, teacher_name = ?, total_students = ?, passed_count = ?,
         grade_0_count = ?, grade_r_count = ?, grade_ms_count = ?,
         char_evaluated = ?, read_evaluated = ?, last_checked_at = ?, error_msg = ''
     WHERE id = ?`
  ).run(
    status,
    finalTeacher,
    totalStudents,
    passedCount,
    grade0,
    gradeR,
    gradeMs,
    charEvaluated,
    readEvaluated,
    nowIso,
    file.id
  );

  return status;
}

router.get('/', requireAuth, (req, res) => {
  const { room = 'ALL', status = 'ALL', search = '' } = req.query;
  const where = [];
  const params = [];

  if (room && room !== 'ALL') {
    where.push('room_name = ?');
    params.push(String(room));
  }
  if (status && status !== 'ALL') {
    where.push('status = ?');
    params.push(String(status));
  }
  if (search && String(search).trim()) {
    where.push('(subject_name LIKE ? OR teacher_name LIKE ? OR file_name LIKE ?)');
    const like = `%${String(search).trim()}%`;
    params.push(like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const files = db
    .prepare(
      `SELECT * FROM porpor_files
       ${whereSql}
       ORDER BY
         CASE status WHEN 'not_started' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'unknown' THEN 3 WHEN 'completed' THEN 4 END,
         room_name ASC, subject_name ASC`
    )
    .all(...params);

  const overall = db
    .prepare(
      `SELECT
        COUNT(*) AS total_files,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress_count,
        SUM(CASE WHEN status = 'not_started' THEN 1 ELSE 0 END) AS not_started_count,
        SUM(CASE WHEN status = 'unknown' THEN 1 ELSE 0 END) AS unknown_count,
        MAX(last_checked_at) AS last_checked_at
       FROM porpor_files`
    )
    .get();

  const rooms = db
    .prepare('SELECT DISTINCT room_name FROM porpor_files ORDER BY room_name ASC')
    .all()
    .map((r) => r.room_name);

  res.json({ overall, rooms, files });
});

router.post('/sync', requireAuth, async (_req, res) => {
  const files = db.prepare('SELECT * FROM porpor_files ORDER BY room_name ASC, subject_name ASC').all();
  let checked = 0;
  let failed = 0;

  // Process in batches of 5 to avoid throttling
  for (let i = 0; i < files.length; i += 5) {
    const batch = files.slice(i, i + 5);
    const results = await Promise.allSettled(batch.map((f) => checkSinglePorPor(f)));
    results.forEach((r, idx) => {
      if (r.status === 'fulfilled') {
        checked++;
      } else {
        failed++;
        const msg = r.reason instanceof Error ? r.reason.message : String(r.reason);
        db.prepare(`UPDATE porpor_files SET error_msg = ?, last_checked_at = ? WHERE id = ?`).run(
          msg,
          new Date().toISOString(),
          batch[idx].id
        );
      }
    });
  }

  res.json({ ok: true, total: files.length, checked, failed });
});

router.post('/files', requireAuth, requireAdmin, (req, res) => {
  const { room_name, subject_name, teacher_name = '', sheet_url, term = '1/2569' } = req.body || {};
  if (!room_name || !subject_name || !sheet_url) {
    return res.status(400).json({ error: 'กรุณากรอกห้อง รายวิชา และลิงก์ Google Sheet ปพ.5' });
  }
  const match = String(sheet_url).match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const sheetId = match ? match[1] : String(sheet_url).trim();
  const cleanRoom = String(room_name).trim();
  const cleanSubject = String(subject_name).trim();
  const teacher = String(teacher_name).trim() || findTeacherForRoomSubject(cleanRoom, cleanSubject);

  db.prepare(
    `INSERT OR REPLACE INTO porpor_files (sheet_id, file_name, room_name, subject_name, teacher_name, term, status)
     VALUES (?, ?, ?, ?, ?, ?, 'unknown')`
  ).run(sheetId, `ปพ ${term} ${cleanRoom} ${cleanSubject}`, cleanRoom, cleanSubject, teacher, String(term).trim());

  res.status(201).json({ ok: true });
});

router.delete('/files/:id', requireAuth, requireAdmin, (req, res) => {
  db.prepare('DELETE FROM porpor_files WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

export default router;
