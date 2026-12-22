import { Router } from 'express';
import db from '../db.js';
import { requireAdmin, requireAuth } from '../auth.js';
import { TEACHER_DIRECTORY, TIMETABLE_SLOTS } from '../timetableData.js';
import { scheduleSyncToSheet } from '../sheetStore.js';

const router = Router();
const ATTENDANCE_START_DATE = '2026-11-18';

db.exec(`
  CREATE TABLE IF NOT EXISTS attendance_sheets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_name TEXT NOT NULL,
    sheet_id TEXT UNIQUE NOT NULL,
    sheet_name TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    last_synced_at TEXT,
    record_count INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS attendance_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sheet_id TEXT NOT NULL,
    room_name TEXT NOT NULL,
    timestamp_raw TEXT NOT NULL,
    check_date TEXT NOT NULL,
    day_of_week TEXT DEFAULT '',
    period TEXT DEFAULT '',
    subject TEXT DEFAULT '',
    teacher_name TEXT NOT NULL,
    present_count INTEGER NOT NULL DEFAULT 0,
    absent_count INTEGER NOT NULL DEFAULT 0,
    sick_count INTEGER NOT NULL DEFAULT 0,
    leave_count INTEGER NOT NULL DEFAULT 0,
    total_students INTEGER NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_att_date ON attendance_records(check_date);
  CREATE INDEX IF NOT EXISTS idx_att_teacher ON attendance_records(teacher_name);
  CREATE INDEX IF NOT EXISTS idx_att_room ON attendance_records(room_name);

  CREATE TABLE IF NOT EXISTS timetable_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_short TEXT NOT NULL,
    teacher_full TEXT NOT NULL,
    day_of_week TEXT NOT NULL,
    period TEXT NOT NULL,
    room_name TEXT NOT NULL,
    subject TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tt_day ON timetable_slots(day_of_week);
  CREATE INDEX IF NOT EXISTS idx_tt_teacher ON timetable_slots(teacher_short);

  CREATE TABLE IF NOT EXISTS school_holidays (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    holiday_date TEXT UNIQUE NOT NULL,
    reason TEXT NOT NULL DEFAULT 'วันหยุดพิเศษ / งดการเรียนการสอน',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS student_attendance_summary (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sheet_id TEXT NOT NULL,
    room_name TEXT NOT NULL,
    student_name TEXT NOT NULL,
    present_count INTEGER NOT NULL DEFAULT 0,
    absent_count INTEGER NOT NULL DEFAULT 0,
    sick_count INTEGER NOT NULL DEFAULT 0,
    leave_count INTEGER NOT NULL DEFAULT 0,
    total_periods INTEGER NOT NULL DEFAULT 0,
    attendance_rate REAL NOT NULL DEFAULT 0,
    UNIQUE(sheet_id, student_name)
  );

  CREATE INDEX IF NOT EXISTS idx_stu_room ON student_attendance_summary(room_name);
  CREATE INDEX IF NOT EXISTS idx_stu_rate ON student_attendance_summary(attendance_rate);

  CREATE TABLE IF NOT EXISTS student_subject_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sheet_id TEXT NOT NULL,
    room_name TEXT NOT NULL,
    student_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    present_count INTEGER NOT NULL DEFAULT 0,
    absent_count INTEGER NOT NULL DEFAULT 0,
    sick_count INTEGER NOT NULL DEFAULT 0,
    leave_count INTEGER NOT NULL DEFAULT 0,
    total_periods INTEGER NOT NULL DEFAULT 0,
    attendance_rate REAL NOT NULL DEFAULT 0,
    UNIQUE(sheet_id, student_name, subject)
  );

  CREATE INDEX IF NOT EXISTS idx_ss_room_stu ON student_subject_attendance(room_name, student_name);
  CREATE INDEX IF NOT EXISTS idx_ss_subject ON student_subject_attendance(subject);

  -- Remove test/pre-term attendance records before start date (2026-11-18)
  DELETE FROM attendance_records WHERE check_date < '2026-11-18';

  -- Recalculate cached student attendance rates with rule: (sick + leave) / 4 = 1 absent
  UPDATE student_attendance_summary
  SET attendance_rate = CASE
    WHEN total_periods > 0 THEN
      ROUND(((total_periods - (absent_count + ((sick_count + leave_count) / 4))) * 100.0) / total_periods, 1)
    ELSE 100
  END;
`);

const DEFAULT_CLASSROOM_SHEETS = [
  ['1/1', '19FOhTenoi0id5c4nhOuZPUk4zNlWjN8PMTp-8kds--0', 'เทอม2(69) 1/1 (การตอบกลับ)'],
  ['1/2', '1IYZ4NFdVz6ScjI5BtoEEVj62XCecfP7oyJXub0yLfUU', 'เทอม2(69) 1/2 (การตอบกลับ)'],
  ['1/3', '1SUWE5zbZ5d7X5WlLAQ0490PXTpj3RRB6I0WnTf6rXs8', 'เทอม2(69) 1/3 (การตอบกลับ)'],
  ['1/4', '1DtpLiAFfPPB592-S7r5J5JtZnH_1Ui4wc1NwMgEvjN4', 'เทอม2(69) 1/4 (การตอบกลับ)'],
  ['1/5', '1fG45HMcIbfor9SSbeI3hZNrJ8lcXRGxtlLJb5a1AoXI', 'เทอม2(69) 1/5 (การตอบกลับ)'],
  ['2/1', '1GgxNYqu84sYKTwEmrSvfdDK_QJnEvgkzwkT5-cKz46Q', 'เทอม2(69) 2/1 (การตอบกลับ)'],
  ['2/2', '1G-qksTLo_eLjyXipnVts2gWISkKsHpXWd6TXU_oePUM', 'เทอม2(69) 2/2 (การตอบกลับ)'],
  ['2/3', '1S9u9bzQK854eJEPCzSrVZSaXa86ajEWdN1_KyT0XbYs', 'เทอม2(69) 2/3 (การตอบกลับ)'],
  ['2/4', '12zTPR8RNnrLDZ9562Y--494urTW-JvqP2nzd7Npvv4E', 'เทอม2(69) 2/4 (การตอบกลับ)'],
  ['3/1', '1zAeW6UoUBT6C4XTZAWPs0zWCKK7ntpclbX8Z2XTkgu4', 'เทอม2(69) 3/1 (การตอบกลับ)'],
  ['3/2', '1oncsiUdIa-hkbnvE73mM7L7463Q5zDvEkoVS4mT2CNc', 'เทอม2(69) 3/2 (การตอบกลับ)'],
  ['3/3', '1hIL7ObPsd_qxcyBBFrTg9G3g1tUrfod3XPNKotJ4Bok', 'เทอม2(69) 3/3 (การตอบกลับ)'],
  ['4/1', '1x4oKC7TUwv9iz21MsFEYRhTq_3eSpiHQTzKUel-N6B0', 'เทอม2(69) 4/1 (การตอบกลับ)'],
  ['4/2', '1wngCuhYrZq8qjsYl9QUoNKeDOLcTf2ptDkXhsWoJ4Xs', 'เทอม2(69) 4/2 (การตอบกลับ)'],
  ['5/1', '14huF0m9lYMEPmWZp59GVT8GfMMxtrd-_nvdlzs7TF0U', 'เทอม2(69) 5/1 (การตอบกลับ)'],
  ['6/1', '1ktzOovOig3y8zXZGNWxG4619a9zz1GTQRClVLF07fcQ', 'เทอม2(69) 6/1 (การตอบกลับ)'],
];

function seedClassroomSheets() {
  // Ensure Term 2(69) sheets replace old Term 1(69) seeded sheets automatically
  const hasTerm1 = db
    .prepare(`SELECT COUNT(*) AS cnt FROM attendance_sheets WHERE sheet_name LIKE 'เทอม1(69)%'`)
    .get();
  if (hasTerm1.cnt > 0) {
    db.prepare(`DELETE FROM attendance_records`).run();
    db.prepare(`DELETE FROM attendance_sheets WHERE sheet_name LIKE 'เทอม1(69)%'`).run();
  }

  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM attendance_sheets').get();
  if (existing.cnt > 0) return;
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO attendance_sheets (room_name, sheet_id, sheet_name) VALUES (?, ?, ?)`
  );
  for (const [room, sheetId, name] of DEFAULT_CLASSROOM_SHEETS) {
    stmt.run(room, sheetId, name);
  }
}

seedClassroomSheets();

function seedTimetable() {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM timetable_slots').get();
  if (existing.cnt > 0) return;
  const fullMap = new Map(TEACHER_DIRECTORY.map(([short, full]) => [short.trim(), full.trim()]));
  const stmt = db.prepare(
    `INSERT INTO timetable_slots (teacher_short, teacher_full, day_of_week, period, room_name, subject)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const [shortName, day, period, room, subject] of TIMETABLE_SLOTS) {
    const cleanShort = shortName.trim();
    const fullName = fullMap.get(cleanShort) || cleanShort;
    stmt.run(cleanShort, fullName, day.trim(), String(period).trim(), room.trim(), subject.trim());
  }
}

seedTimetable();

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

// Parse Google Form Thai/EN timestamps like "13/6/2026, 16:06:49" or "2026-06-13 16:06:49"
function extractIsoDate(tsRaw) {
  const s = String(tsRaw || '').trim();
  // Match DD/MM/YYYY
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    let year = Number(dmy[3]);
    if (year > 2400) year -= 543; // Buddhist year -> CE
    return `${year}-${month}-${day}`;
  }
  // Match YYYY-MM-DD
  const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    let year = Number(ymd[1]);
    if (year > 2400) year -= 543;
    return `${year}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
  }
  return '';
}

async function syncSingleSheet(sheet) {
  const url = `https://docs.google.com/spreadsheets/d/${sheet.sheet_id}/export?format=csv`;
  const resp = await fetch(url, { redirect: 'follow' });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  const csvText = (await resp.text()).replace(/^\uFEFF/, '');
  const rows = parseCsv(csvText);

  // Find header row containing ประทับเวลา or Timestamp
  let headerIdx = rows.findIndex(
    (r) =>
      r[0] &&
      (r[0].includes('ประทับเวลา') || r[0].toLowerCase().includes('timestamp'))
  );
  if (headerIdx === -1) {
    headerIdx = 0;
  }

  const header = rows[headerIdx] || [];
  const idxDay = header.findIndex((h) => h.includes('วัน'));
  const idxPeriod = header.findIndex((h) => h.includes('คาบ'));
  const idxSubject = header.findIndex((h) => h.includes('วิชา'));
  const idxTeacher = header.findIndex((h) => h.includes('คร') || h.includes('ผู้สอน'));

  const studentStartCol = Math.max(idxTeacher, idxSubject, idxPeriod, idxDay, 0) + 1;

  // Map student columns from header: e.g. "ชื่อ [เด็กชาย นบีล ยูนุ๊]" -> "เด็กชาย นบีล ยูนุ๊"
  const studentCols = [];
  for (let c = studentStartCol; c < header.length; c++) {
    const rawHeader = (header[c] || '').trim();
    if (!rawHeader) continue;
    const bracketMatch = rawHeader.match(/\[(.+?)\]/);
    const cleanName = (bracketMatch ? bracketMatch[1] : rawHeader).replace(/\s+/g, ' ').trim();
    if (!cleanName) continue;
    studentCols.push({
      colIdx: c,
      name: cleanName,
      present: 0,
      absent: 0,
      sick: 0,
      leave: 0,
    });
  }

  const stuSubMap = new Map();

  const parsed = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const tsRaw = (r[0] || '').trim();
    if (!tsRaw) continue;
    const checkDate = extractIsoDate(tsRaw);
    if (!checkDate || checkDate < ATTENDANCE_START_DATE) continue;

    const teacherName = (idxTeacher >= 0 ? r[idxTeacher] : r[4] || '').trim();
    if (!teacherName) continue;

    const subjectName = (idxSubject >= 0 ? r[idxSubject] : r[3] || '').trim() || 'ไม่ระบุวิชา';

    let present = 0;
    let absent = 0;
    let sick = 0;
    let leave = 0;

    for (const sc of studentCols) {
      const val = (r[sc.colIdx] || '').trim();
      if (!val) continue;

      const ssKey = `${sc.name}|||${subjectName}`;
      let ss = stuSubMap.get(ssKey);
      if (!ss) {
        ss = { student: sc.name, subject: subjectName, present: 0, absent: 0, sick: 0, leave: 0 };
        stuSubMap.set(ssKey, ss);
      }

      if (val.includes('มา')) {
        present++;
        sc.present++;
        ss.present++;
      } else if (val.includes('ขาด')) {
        absent++;
        sc.absent++;
        ss.absent++;
      } else if (val.includes('ป่วย')) {
        sick++;
        sc.sick++;
        ss.sick++;
      } else if (val.includes('ลา')) {
        leave++;
        sc.leave++;
        ss.leave++;
      }
    }

    parsed.push({
      timestamp_raw: tsRaw,
      check_date: checkDate,
      day_of_week: (idxDay >= 0 ? r[idxDay] : r[1] || '').trim(),
      period: (idxPeriod >= 0 ? r[idxPeriod] : r[2] || '').trim(),
      subject: subjectName,
      teacher_name: teacherName,
      present_count: present,
      absent_count: absent,
      sick_count: sick,
      leave_count: leave,
      total_students: present + absent + sick + leave,
    });
  }

  db.prepare('DELETE FROM attendance_records WHERE sheet_id = ?').run(sheet.sheet_id);
  const insertRec = db.prepare(
    `INSERT INTO attendance_records
      (sheet_id, room_name, timestamp_raw, check_date, day_of_week, period, subject, teacher_name, present_count, absent_count, sick_count, leave_count, total_students)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const rec of parsed) {
    insertRec.run(
      sheet.sheet_id,
      sheet.room_name,
      rec.timestamp_raw,
      rec.check_date,
      rec.day_of_week,
      rec.period,
      rec.subject,
      rec.teacher_name,
      rec.present_count,
      rec.absent_count,
      rec.sick_count,
      rec.leave_count,
      rec.total_students
    );
  }

  // Save per-student summary for this room
  db.prepare('DELETE FROM student_attendance_summary WHERE sheet_id = ?').run(sheet.sheet_id);
  const insertStu = db.prepare(
    `INSERT OR REPLACE INTO student_attendance_summary
      (sheet_id, room_name, student_name, present_count, absent_count, sick_count, leave_count, total_periods, attendance_rate)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const sc of studentCols) {
    const total = sc.present + sc.absent + sc.sick + sc.leave;
    const leaveAsAbsent = Math.floor((sc.sick + sc.leave) / 4);
    const effectiveAbsent = sc.absent + leaveAsAbsent;
    const rate = total > 0 ? Math.round(((total - effectiveAbsent) / total) * 1000) / 10 : 100;
    insertStu.run(
      sheet.sheet_id,
      sheet.room_name,
      sc.name,
      sc.present,
      sc.absent,
      sc.sick,
      sc.leave,
      total,
      rate
    );
  }

  // Save per-student per-subject summary (for per-subject มส. calculation)
  db.prepare('DELETE FROM student_subject_attendance WHERE sheet_id = ?').run(sheet.sheet_id);
  const insertStuSub = db.prepare(
    `INSERT OR REPLACE INTO student_subject_attendance
      (sheet_id, room_name, student_name, subject, present_count, absent_count, sick_count, leave_count, total_periods, attendance_rate)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const ss of stuSubMap.values()) {
    const total = ss.present + ss.absent + ss.sick + ss.leave;
    const leaveAsAbsent = Math.floor((ss.sick + ss.leave) / 4);
    const effectiveAbsent = ss.absent + leaveAsAbsent;
    const rate = total > 0 ? Math.round(((total - effectiveAbsent) / total) * 1000) / 10 : 100;
    insertStuSub.run(
      sheet.sheet_id,
      sheet.room_name,
      ss.student,
      ss.subject,
      ss.present,
      ss.absent,
      ss.sick,
      ss.leave,
      total,
      rate
    );
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE attendance_sheets SET last_synced_at = ?, record_count = ? WHERE sheet_id = ?`
  ).run(nowIso, parsed.length, sheet.sheet_id);

  return parsed.length;
}

export async function syncAllAttendanceSheets() {
  const sheets = db
    .prepare('SELECT * FROM attendance_sheets WHERE active = 1 ORDER BY room_name ASC')
    .all();

  const results = await Promise.allSettled(sheets.map((s) => syncSingleSheet(s)));

  let syncedRooms = 0;
  let totalRecords = 0;
  const errors = [];

  results.forEach((r, idx) => {
    if (r.status === 'fulfilled') {
      syncedRooms++;
      totalRecords += r.value;
    } else {
      errors.push({
        room: sheets[idx].room_name,
        error: r.reason instanceof Error ? r.reason.message : String(r.reason),
      });
    }
  });

  return {
    ok: true,
    syncedRooms,
    totalRooms: sheets.length,
    totalRecords,
    errors,
    syncedAt: new Date().toISOString(),
  };
}

// Sync all active classroom sheets in parallel
router.post('/sync', requireAuth, async (_req, res) => {
  const result = await syncAllAttendanceSheets();
  res.json(result);
});

// Summary & filtered attendance data
router.get('/summary', requireAuth, (req, res) => {
  const { date = '', room = 'ALL', teacher = '' } = req.query;

  const sheets = db
    .prepare('SELECT * FROM attendance_sheets WHERE active = 1 ORDER BY room_name ASC')
    .all();

  const where = ['check_date >= ?'];
  const params = [ATTENDANCE_START_DATE];

  if (date && String(date).trim()) {
    where.push('check_date = ?');
    params.push(String(date).trim());
  }
  if (room && room !== 'ALL') {
    where.push('room_name = ?');
    params.push(String(room));
  }
  if (teacher && String(teacher).trim()) {
    where.push('(teacher_name LIKE ? OR subject LIKE ?)');
    const like = `%${String(teacher).trim()}%`;
    params.push(like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const isTeacher = req.user.role === 'teacher';

  if (isTeacher) {
    // Teacher sees ONLY their own attendance records
    const allRecs = db
      .prepare(
        `SELECT * FROM attendance_records
         ${whereSql}
         ORDER BY check_date DESC, id DESC`
      )
      .all(...params);

    // Find teacher's short name in timetable for accurate matching
    const ttMatch = db
      .prepare('SELECT DISTINCT teacher_short, teacher_full FROM timetable_slots')
      .all()
      .find((t) => teacherMatches(t.teacher_short, t.teacher_full, req.user.full_name));

    const myShort = ttMatch?.teacher_short || req.user.full_name;
    const myFull = ttMatch?.teacher_full || req.user.full_name;
    const myLogs = allRecs.filter((r) => teacherMatches(myShort, myFull, r.teacher_name));

    const distinctRooms = new Set(myLogs.map((r) => r.room_name));
    const distinctDays = new Set(myLogs.map((r) => r.check_date));
    const dateCountMap = new Map();
    for (const r of myLogs) {
      dateCountMap.set(r.check_date, (dateCountMap.get(r.check_date) || 0) + 1);
    }
    const availableDates = Array.from(dateCountMap.entries())
      .map(([check_date, cnt]) => ({ check_date, cnt }))
      .sort((a, b) => b.check_date.localeCompare(a.check_date));

    const lastSynced = db
      .prepare('SELECT MAX(last_synced_at) AS ts FROM attendance_sheets')
      .get()?.ts;

    return res.json({
      overall: {
        total_checks: myLogs.length,
        total_teachers: 1,
        active_rooms: distinctRooms.size,
        total_rooms: distinctRooms.size,
        latest_date: myLogs[0]?.check_date || null,
        last_synced_at: lastSynced || null,
      },
      byTeacher: myLogs.length
        ? [
            {
              teacher_name: req.user.full_name,
              check_count: myLogs.length,
              rooms_count: distinctRooms.size,
              days_count: distinctDays.size,
              rooms_list: Array.from(distinctRooms).join(', '),
              subjects_list: Array.from(new Set(myLogs.map((r) => r.subject).filter(Boolean))).join(', '),
              last_date: myLogs[0]?.check_date || null,
              last_timestamp: myLogs[0]?.timestamp_raw || null,
            },
          ]
        : [],
      byRoom: [],
      logs: myLogs.slice(0, 200),
      availableDates,
    });
  }

  const byTeacher = db
    .prepare(
      `SELECT teacher_name,
        COUNT(*) AS check_count,
        COUNT(DISTINCT room_name) AS rooms_count,
        COUNT(DISTINCT check_date) AS days_count,
        GROUP_CONCAT(DISTINCT room_name) AS rooms_list,
        GROUP_CONCAT(DISTINCT subject) AS subjects_list,
        MAX(check_date) AS last_date,
        MAX(timestamp_raw) AS last_timestamp
       FROM attendance_records
       ${whereSql}
       GROUP BY teacher_name
       ORDER BY check_count DESC, teacher_name ASC`
    )
    .all(...params);

  const byRoomRows = db
    .prepare(
      `SELECT room_name,
        COUNT(*) AS check_count,
        COUNT(DISTINCT teacher_name) AS teachers_count,
        COUNT(DISTINCT check_date) AS days_count,
        MAX(check_date) AS last_date,
        MAX(timestamp_raw) AS last_timestamp
       FROM attendance_records
       ${whereSql}
       GROUP BY room_name`
    )
    .all(...params);

  const roomMap = new Map(byRoomRows.map((r) => [r.room_name, r]));
  const byRoom = sheets.map((s) => {
    const stat = roomMap.get(s.room_name);
    return {
      id: s.id,
      room_name: s.room_name,
      sheet_id: s.sheet_id,
      sheet_name: s.sheet_name,
      last_synced_at: s.last_synced_at,
      check_count: stat?.check_count || 0,
      teachers_count: stat?.teachers_count || 0,
      days_count: stat?.days_count || 0,
      last_date: stat?.last_date || null,
      last_timestamp: stat?.last_timestamp || null,
    };
  });

  const logs = db
    .prepare(
      `SELECT * FROM attendance_records
       ${whereSql}
       ORDER BY check_date DESC, id DESC
       LIMIT 200`
    )
    .all(...params);

  const availableDates = db
    .prepare(
      `SELECT check_date, COUNT(*) AS cnt
       FROM attendance_records
       WHERE check_date >= ?
       GROUP BY check_date
       ORDER BY check_date DESC
       LIMIT 60`
    )
    .all(ATTENDANCE_START_DATE);

  const overall = db
    .prepare(
      `SELECT COUNT(*) AS total_checks,
        COUNT(DISTINCT teacher_name) AS total_teachers,
        COUNT(DISTINCT room_name) AS active_rooms,
        MAX(check_date) AS latest_date
       FROM attendance_records
       ${whereSql}`
    )
    .get(...params);

  const lastSynced = db
    .prepare('SELECT MAX(last_synced_at) AS ts FROM attendance_sheets')
    .get()?.ts;

  res.json({
    overall: {
      ...overall,
      total_rooms: sheets.length,
      last_synced_at: lastSynced || null,
    },
    byTeacher,
    byRoom,
    logs,
    availableDates,
  });
});

// Admin: add new classroom sheet
router.post('/sheets', requireAuth, requireAdmin, (req, res) => {
  const { room_name, sheet_url, sheet_name = '' } = req.body || {};
  if (!room_name || !sheet_url) {
    return res.status(400).json({ error: 'กรุณาระบุชื่อห้องเรียนและลิงก์ Google Sheet' });
  }
  const match = String(sheet_url).match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const sheetId = match ? match[1] : String(sheet_url).trim();
  const cleanRoom = String(room_name).trim();
  const cleanName = String(sheet_name).trim() || `เช็คชื่อห้อง ${cleanRoom}`;

  db.prepare(
    `INSERT OR REPLACE INTO attendance_sheets (room_name, sheet_id, sheet_name, active)
     VALUES (?, ?, ?, 1)`
  ).run(cleanRoom, sheetId, cleanName);

  res.status(201).json({ ok: true });
});

router.delete('/sheets/:id', requireAuth, requireAdmin, (req, res) => {
  const sheet = db
    .prepare('SELECT sheet_id FROM attendance_sheets WHERE id = ?')
    .get(Number(req.params.id));
  if (sheet) {
    db.prepare('DELETE FROM attendance_records WHERE sheet_id = ?').run(sheet.sheet_id);
    db.prepare('DELETE FROM attendance_sheets WHERE id = ?').run(Number(req.params.id));
  }
  res.json({ ok: true });
});

const THAI_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];

function getThaiDayOfWeek(isoDate) {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return THAI_DAYS[d.getDay()] || '';
}

// Excel timetable slot -> actual class period (skipping break slot 4 and lunch slot 7)
const SLOT_TO_PERIOD = {
  '1': '1',
  '2': '2',
  '3': '3',
  '5': '4',
  '6': '5',
  '8': '6',
  '9': '7',
  '10': '8',
};

function mapSlotToPeriod(slotPeriod) {
  return SLOT_TO_PERIOD[String(slotPeriod)] || String(slotPeriod);
}

function extractPeriods(periodStr) {
  const matches = String(periodStr || '').match(/\d+/g);
  return matches ? matches : [];
}

function normalizeName(name) {
  return String(name || '')
    .replace(/^(อ\.|ครู|นาย|นางสาว|นาง)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function teacherMatches(slotShort, slotFull, recordName) {
  const rec = normalizeName(recordName);
  const sh = normalizeName(slotShort);
  const fl = normalizeName(slotFull);
  if (!rec) return false;
  if (rec === sh || rec === fl || rec.includes(sh) || fl.includes(rec)) return true;
  // Compare last name when both have 2 tokens (e.g., เตาเพชร มะแซ vs เตาฟิก มะแซ)
  const recParts = rec.split(' ');
  const flParts = fl.split(' ');
  if (recParts.length >= 2 && flParts.length >= 2) {
    if (recParts[recParts.length - 1] === flParts[flParts.length - 1] && recParts[0].slice(0, 3) === flParts[0].slice(0, 3)) {
      return true;
    }
  }
  return false;
}

// Compare actual attendance_records against real school timetable_slots
router.get('/compliance', requireAuth, (req, res) => {
  const { date = '', room = 'ALL', teacher = '' } = req.query;
  const cleanDate = String(date || '').trim();
  const cleanRoom = String(room || 'ALL').trim();
  const cleanTeacher = String(teacher || '').trim().toLowerCase();

  const holidays = db
    .prepare('SELECT id, holiday_date, reason FROM school_holidays ORDER BY holiday_date DESC')
    .all();
  const holidayMap = new Map(holidays.map((h) => [h.holiday_date, h.reason]));

  let evaluatedDates = [];
  let skippedLowActivityDates = [];
  let selectedHolidayReason = null;

  if (cleanDate) {
    if (holidayMap.has(cleanDate)) {
      selectedHolidayReason = holidayMap.get(cleanDate);
      evaluatedDates = [];
    } else {
      evaluatedDates = [cleanDate];
    }
  } else {
    const dateCounts = db
      .prepare(
        `SELECT check_date, COUNT(*) AS cnt
         FROM attendance_records
         WHERE check_date >= ?
         GROUP BY check_date
         ORDER BY check_date DESC
         LIMIT 60`
      )
      .all(ATTENDANCE_START_DATE);

    for (const row of dateCounts) {
      const dow = getThaiDayOfWeek(row.check_date);
      if (!dow || dow === 'ศุกร์' || dow === 'เสาร์') continue;
      if (holidayMap.has(row.check_date)) continue;
      // Ignore dates with < 5 total checks across the whole school (likely holiday/test/backdated)
      if (row.cnt < 5) {
        skippedLowActivityDates.push({ date: row.check_date, count: row.cnt });
        continue;
      }
      evaluatedDates.push(row.check_date);
    }
  }

  const allSlots = db
    .prepare(
      `SELECT * FROM timetable_slots ORDER BY room_name ASC, CAST(period AS INTEGER) ASC`
    )
    .all();

  const isTeacher = req.user.role === 'teacher';
  const slotsByDay = new Map();
  for (const s of allSlots) {
    if (isTeacher && !teacherMatches(s.teacher_short, s.teacher_full, req.user.full_name)) {
      continue;
    }
    if (cleanRoom !== 'ALL' && s.room_name !== cleanRoom) continue;
    if (
      !isTeacher &&
      cleanTeacher &&
      !s.teacher_short.toLowerCase().includes(cleanTeacher) &&
      !s.teacher_full.toLowerCase().includes(cleanTeacher) &&
      !s.subject.toLowerCase().includes(cleanTeacher)
    ) {
      continue;
    }
    const list = slotsByDay.get(s.day_of_week) || [];
    list.push(s);
    slotsByDay.set(s.day_of_week, list);
  }

  // Fetch records for evaluated dates
  const recordsByDateRoom = new Map();
  if (evaluatedDates.length > 0) {
    const placeholders = evaluatedDates.map(() => '?').join(',');
    const recs = db
      .prepare(
        `SELECT check_date, room_name, period, subject, teacher_name, timestamp_raw
         FROM attendance_records
         WHERE check_date IN (${placeholders})`
      )
      .all(...evaluatedDates);

    for (const r of recs) {
      const key = `${r.check_date}|${r.room_name}`;
      const list = recordsByDateRoom.get(key) || [];
      list.push(r);
      recordsByDateRoom.set(key, list);
    }
  }

  const teacherStats = new Map();
  const missedSlots = [];
  let expectedTotal = 0;
  let checkedTotal = 0;

  for (const d of evaluatedDates) {
    const dow = getThaiDayOfWeek(d);
    const daySlots = slotsByDay.get(dow) || [];

    for (const slot of daySlots) {
      expectedTotal++;
      const recs = recordsByDateRoom.get(`${d}|${slot.room_name}`) || [];
      const actualPeriod = mapSlotToPeriod(slot.period);

      // Match by mapped class period (1-8) OR teacher name on that room/date
      const matched = recs.some((r) => {
        const periods = extractPeriods(r.period);
        if (periods.includes(actualPeriod)) return true;
        if (teacherMatches(slot.teacher_short, slot.teacher_full, r.teacher_name)) {
          return true;
        }
        return false;
      });

      let stat = teacherStats.get(slot.teacher_short);
      if (!stat) {
        stat = {
          teacher_short: slot.teacher_short,
          teacher_full: slot.teacher_full,
          expected: 0,
          checked: 0,
          missed: 0,
          missed_details: [],
        };
        teacherStats.set(slot.teacher_short, stat);
      }

      stat.expected++;
      if (matched) {
        checkedTotal++;
        stat.checked++;
      } else {
        stat.missed++;
        const detail = {
          date: d,
          day_of_week: dow,
          period: actualPeriod,
          room_name: slot.room_name,
          subject: slot.subject,
          teacher_short: slot.teacher_short,
          teacher_full: slot.teacher_full,
        };
        if (stat.missed_details.length < 30) {
          stat.missed_details.push(detail);
        }
        if (missedSlots.length < 300) {
          missedSlots.push(detail);
        }
      }
    }
  }

  const byTeacher = Array.from(teacherStats.values())
    .map((s) => ({
      ...s,
      rate: s.expected > 0 ? Math.round((s.checked / s.expected) * 100) : 100,
    }))
    .sort((a, b) => b.missed - a.missed || a.rate - b.rate || a.teacher_short.localeCompare(b.teacher_short));

  const incompleteTeachers = byTeacher.filter((t) => t.missed > 0).length;

  res.json({
    mode: cleanDate ? 'single_date' : 'all_dates',
    selectedDate: cleanDate || null,
    dayOfWeek: cleanDate ? getThaiDayOfWeek(cleanDate) : null,
    selectedHolidayReason,
    evaluatedDatesCount: evaluatedDates.length,
    skippedLowActivityDates,
    holidays,
    overall: {
      expected_slots: expectedTotal,
      checked_slots: checkedTotal,
      missed_slots: expectedTotal - checkedTotal,
      compliance_rate: expectedTotal > 0 ? Math.round((checkedTotal / expectedTotal) * 100) : 0,
      incomplete_teachers: incompleteTeachers,
      total_scheduled_teachers: byTeacher.length,
    },
    byTeacher,
    missedSlots,
  });
});

// Holiday management
router.get('/holidays', requireAuth, (_req, res) => {
  const holidays = db
    .prepare('SELECT id, holiday_date, reason, created_at FROM school_holidays ORDER BY holiday_date DESC')
    .all();
  res.json({ holidays });
});

router.post('/holidays', requireAuth, requireAdmin, (req, res) => {
  const { holiday_date, reason = 'วันหยุดพิเศษ / งดการเรียนการสอน' } = req.body || {};
  if (!holiday_date) {
    return res.status(400).json({ error: 'กรุณาระบุวันที่หยุด' });
  }
  db.prepare(
    `INSERT INTO school_holidays (holiday_date, reason)
     VALUES (?, ?)
     ON CONFLICT(holiday_date) DO UPDATE SET reason = excluded.reason`
  ).run(String(holiday_date).trim(), String(reason).trim() || 'วันหยุดพิเศษ / งดการเรียนการสอน');
  scheduleSyncToSheet();
  res.status(201).json({ ok: true });
});

router.delete('/holidays/:id', requireAuth, requireAdmin, (req, res) => {
  db.prepare('DELETE FROM school_holidays WHERE id = ?').run(Number(req.params.id));
  scheduleSyncToSheet();
  res.json({ ok: true });
});

// Helper: lookup periods per week for (room_name, formSubject) from timetable_slots
function buildPeriodsPerWeekLookup() {
  const rows = db
    .prepare(
      `SELECT room_name, subject, COUNT(*) AS cnt
       FROM timetable_slots
       GROUP BY room_name, subject`
    )
    .all();

  const byRoom = new Map();
  for (const r of rows) {
    const list = byRoom.get(r.room_name) || [];
    list.push({ subject: r.subject, cnt: r.cnt });
    byRoom.set(r.room_name, list);
  }

  function norm(s) {
    return String(s || '')
      .replace(/[๐-๙0-9\s\.\-\(\)]+/g, '')
      .toLowerCase();
  }

  function subjectKey(s) {
    const n = norm(s);
    if (n.includes('คณิต') && (n.includes('เพิ่ม') || n.includes('เติม') || n.includes('เสริม'))) return 'math_extra';
    if (n.includes('คณิต')) return 'math';
    if (n.includes('อังกฤษ') && (n.includes('เพิ่ม') || n.includes('อ่าน') || n.includes('สื่อสาร') || n.includes('ศึกษา'))) return 'eng_extra';
    if (n.includes('อังกฤษ')) return 'eng';
    if (n.includes('ไทย') && (n.includes('เพิ่ม') || n.includes('เติม'))) return 'thai_extra';
    if (n.includes('ไทย')) return 'thai';
    if (n.includes('โครงงาน')) return 'sci_project';
    if (n.includes('โลก') || n.includes('อวกาศ')) return 'earth_sci';
    if (n.includes('กายภาพ') || n.includes('วิทย์กาย')) return 'phys_sci';
    if (n.includes('ฟิสิกส์')) return 'physics';
    if (n.includes('เคมี')) return 'chemistry';
    if (n.includes('ชีว')) return 'biology';
    if (n.includes('คำนวณ') || n.includes('เทคโนโลยี')) return 'tech';
    if (n.includes('ประวัติ')) return 'history';
    if (n.includes('ภูมิศาสตร์')) return 'geography';
    if (n.includes('เศรษฐ')) return 'economics';
    if (n.includes('สังคม')) return 'social';
    if (n.includes('สุข') || n.includes('พละ')) return 'pe';
    if (n.includes('ศิลป')) return 'art';
    if (n.includes('การงาน')) return 'career';
    if (n.includes('วิทย')) return 'science';
    return n;
  }

  return function getPeriodsPerWeek(roomName, subjectName) {
    const list = byRoom.get(roomName) || [];
    const targetNorm = norm(subjectName);
    const targetKey = subjectKey(subjectName);
    for (const item of list) {
      if (norm(item.subject) === targetNorm) return item.cnt;
    }
    for (const item of list) {
      if (subjectKey(item.subject) === targetKey) return item.cnt;
    }
    return 2; // Default fallback: 2 periods/week (max 8 absences)
  };
}

// Student attendance summary (with per-subject มส. based on periods_per_week * 4)
router.get('/students', requireAuth, (req, res) => {
  const { room = 'ALL', subject = 'ALL', search = '', risk = 'all' } = req.query;
  const cleanRoom = String(room || 'ALL');
  const cleanSubject = String(subject || 'ALL');
  const cleanSearch = String(search || '').trim();

  const getPeriodsPerWeek = buildPeriodsPerWeekLookup();
  const subjectCountRow = db.prepare('SELECT COUNT(*) AS cnt FROM student_subject_attendance').get();
  const hasSubjectData = (subjectCountRow?.cnt || 0) > 0;

  // Load all subject rows (unfiltered by room for accurate per-room badges, filtered for display)
  const allRowsRaw = db
    .prepare(
      `SELECT *,
        ((sick_count + leave_count) / 4) AS leave_as_absent,
        (absent_count + ((sick_count + leave_count) / 4)) AS effective_absent
       FROM student_subject_attendance
       ORDER BY room_name ASC, subject ASC`
    )
    .all();

  // Enrich every subject row with periods_per_week, max_absent (periods * 4), and ms_status
  const allEnriched = allRowsRaw.map((r) => {
    const periodsPerWeek = getPeriodsPerWeek(r.room_name, r.subject);
    const maxAbsent = periodsPerWeek * 4;
    const warnThreshold = Math.ceil(maxAbsent * 0.75);
    let msStatus = 'normal';
    if (r.effective_absent > maxAbsent) {
      msStatus = 'ms';
    } else if (r.effective_absent >= warnThreshold && r.effective_absent > 0) {
      msStatus = 'warning';
    }
    return {
      ...r,
      periods_per_week: periodsPerWeek,
      max_absent: maxAbsent,
      ms_status: msStatus,
    };
  });

  // Compute exact per-room มส. student counts from allEnriched
  const roomMsStudents = new Map();
  for (const r of allEnriched) {
    if (r.ms_status === 'ms') {
      let set = roomMsStudents.get(r.room_name);
      if (!set) {
        set = new Set();
        roomMsStudents.set(r.room_name, set);
      }
      set.add(r.student_name);
    }
  }

  const scopedSubjectRows = allEnriched.filter((r) => {
    if (cleanRoom !== 'ALL' && r.room_name !== cleanRoom) return false;
    if (cleanSubject !== 'ALL' && r.subject !== cleanSubject) return false;
    return true;
  });

  const subjectsByStudent = new Map();
  for (const row of scopedSubjectRows) {
    const key = `${row.room_name}|||${row.student_name}`;
    const list = subjectsByStudent.get(key) || [];
    list.push(row);
    subjectsByStudent.set(key, list);
  }

  let students = [];
  if (cleanSubject !== 'ALL') {
    students = scopedSubjectRows
      .filter((r) => !cleanSearch || r.student_name.toLowerCase().includes(cleanSearch.toLowerCase()))
      .map((r) => {
        const isMs = r.ms_status === 'ms';
        const isWarn = r.ms_status === 'warning';
        return {
          ...r,
          risk_subjects: isMs
            ? [
                {
                  subject: r.subject,
                  rate: r.attendance_rate,
                  effective_absent: r.effective_absent,
                  max_absent: r.max_absent,
                  periods_per_week: r.periods_per_week,
                  total_periods: r.total_periods,
                },
              ]
            : [],
          warning_subjects: isWarn
            ? [
                {
                  subject: r.subject,
                  effective_absent: r.effective_absent,
                  max_absent: r.max_absent,
                  periods_per_week: r.periods_per_week,
                },
              ]
            : [],
          risk_subject_count: isMs ? 1 : 0,
          has_warning_subject: isWarn,
          subjects: [r],
        };
      });
  } else {
    const where = [];
    const params = [];
    if (cleanRoom !== 'ALL') {
      where.push('room_name = ?');
      params.push(cleanRoom);
    }
    if (cleanSearch) {
      where.push('student_name LIKE ?');
      params.push(`%${cleanSearch}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const baseStudents = db
      .prepare(
        `SELECT *,
          ((sick_count + leave_count) / 4) AS leave_as_absent,
          (absent_count + ((sick_count + leave_count) / 4)) AS effective_absent
         FROM student_attendance_summary
         ${whereSql}`
      )
      .all(...params);

    students = baseStudents.map((s) => {
      const subList = (subjectsByStudent.get(`${s.room_name}|||${s.student_name}`) || []).sort(
        (a, b) =>
          (b.ms_status === 'ms' ? 2 : b.ms_status === 'warning' ? 1 : 0) -
            (a.ms_status === 'ms' ? 2 : a.ms_status === 'warning' ? 1 : 0) ||
          b.effective_absent - a.effective_absent
      );
      const riskSubs = subList
        .filter((x) => x.ms_status === 'ms')
        .map((x) => ({
          subject: x.subject,
          rate: x.attendance_rate,
          effective_absent: x.effective_absent,
          max_absent: x.max_absent,
          periods_per_week: x.periods_per_week,
          total_periods: x.total_periods,
        }));
      const warnSubs = subList
        .filter((x) => x.ms_status === 'warning')
        .map((x) => ({
          subject: x.subject,
          effective_absent: x.effective_absent,
          max_absent: x.max_absent,
          periods_per_week: x.periods_per_week,
        }));
      return {
        ...s,
        risk_subjects: riskSubs,
        warning_subjects: warnSubs,
        risk_subject_count: riskSubs.length,
        has_warning_subject: warnSubs.length > 0,
        subjects: subList,
      };
    });
  }

  const filteredStudents = students
    .filter((s) => {
      if (risk === 'below80') return s.risk_subject_count > 0;
      if (risk === 'warning') return s.risk_subject_count === 0 && s.has_warning_subject;
      return true;
    })
    .sort(
      (a, b) =>
        b.risk_subject_count - a.risk_subject_count ||
        (b.has_warning_subject ? 1 : 0) - (a.has_warning_subject ? 1 : 0) ||
        b.effective_absent - a.effective_absent ||
        a.room_name.localeCompare(b.room_name) ||
        a.student_name.localeCompare(b.student_name)
    );

  const below80Count = students.filter((s) => s.risk_subject_count > 0).length;
  const warningCount = students.filter((s) => s.risk_subject_count === 0 && s.has_warning_subject).length;
  const totalPresent = students.reduce((acc, s) => acc + s.present_count, 0);
  const totalAbsent = students.reduce((acc, s) => acc + s.absent_count, 0);
  const totalSick = students.reduce((acc, s) => acc + s.sick_count, 0);
  const totalLeave = students.reduce((acc, s) => acc + s.leave_count, 0);
  const withPeriods = students.filter((s) => s.total_periods > 0);
  const avgRate =
    withPeriods.length > 0
      ? Math.round((withPeriods.reduce((acc, s) => acc + s.attendance_rate, 0) / withPeriods.length) * 10) / 10
      : 0;

  const byRoomRaw = db
    .prepare(
      `SELECT room_name,
        COUNT(*) AS student_count,
        ROUND(AVG(CASE WHEN total_periods > 0 THEN attendance_rate END), 1) AS avg_rate,
        MAX(total_periods) AS max_periods
       FROM student_attendance_summary
       GROUP BY room_name
       ORDER BY room_name ASC`
    )
    .all();

  const byRoom = byRoomRaw.map((r) => ({
    ...r,
    below80_count: roomMsStudents.get(r.room_name)?.size || 0,
  }));

  const subjects = db
    .prepare(
      `SELECT DISTINCT subject FROM student_subject_attendance
       ${cleanRoom !== 'ALL' ? 'WHERE room_name = ?' : ''}
       ORDER BY subject ASC`
    )
    .all(...(cleanRoom !== 'ALL' ? [cleanRoom] : []))
    .map((r) => r.subject);

  const lastSynced = db
    .prepare('SELECT MAX(last_synced_at) AS ts FROM attendance_sheets')
    .get()?.ts;

  res.json({
    hasSubjectData,
    overall: {
      total_students: students.length,
      below80_count: below80Count,
      warning_count: warningCount,
      avg_rate: avgRate,
      total_present: totalPresent,
      total_absent: totalAbsent,
      total_sick: totalSick,
      total_leave: totalLeave,
      last_synced_at: lastSynced || null,
    },
    byRoom,
    subjects,
    students: filteredStudents,
  });
});

router.get('/students/export-csv', requireAuth, (req, res) => {
  const { room = 'ALL', subject = 'ALL', risk = 'all' } = req.query;
  const cleanRoom = String(room || 'ALL');
  const cleanSubject = String(subject || 'ALL');
  const getPeriodsPerWeek = buildPeriodsPerWeekLookup();

  const where = [];
  const params = [];
  if (cleanRoom !== 'ALL') {
    where.push('room_name = ?');
    params.push(cleanRoom);
  }
  if (cleanSubject !== 'ALL') {
    where.push('subject = ?');
    params.push(cleanSubject);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rowsRaw = db
    .prepare(
      `SELECT room_name, student_name, subject, present_count, absent_count, sick_count, leave_count, total_periods, attendance_rate
       FROM student_subject_attendance
       ${whereSql}
       ORDER BY room_name ASC, student_name ASC, subject ASC`
    )
    .all(...params);

  const rows = rowsRaw
    .map((r) => {
      const periodsPerWeek = getPeriodsPerWeek(r.room_name, r.subject);
      const maxAbsent = periodsPerWeek * 4;
      const leaveAsAbsent = Math.floor((r.sick_count + r.leave_count) / 4);
      const effectiveAbsent = r.absent_count + leaveAsAbsent;
      const msStatus =
        effectiveAbsent > maxAbsent
          ? 'มส.'
          : effectiveAbsent >= Math.ceil(maxAbsent * 0.75) && effectiveAbsent > 0
          ? 'ใกล้ มส.'
          : 'ปกติ';
      return { ...r, periodsPerWeek, maxAbsent, leaveAsAbsent, effectiveAbsent, msStatus };
    })
    .filter((r) => {
      if (risk === 'below80') return r.msStatus === 'มส.';
      if (risk === 'warning') return r.msStatus === 'ใกล้ มส.';
      return true;
    });

  const esc = (v) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const headers = [
    'ห้อง',
    'ชื่อ-สกุลนักเรียน',
    'รายวิชา',
    'คาบ/สัปดาห์',
    'ขาดได้สูงสุด (คาบ)',
    'มา (คาบ)',
    'ขาดจริง (คาบ)',
    'ลาป่วย (คาบ)',
    'ลากิจ (คาบ)',
    'แปลงลาเป็นขาด (4:1)',
    'ขาดสุทธิ (คาบ)',
    'รวมคาบที่เช็ค',
    'สถานะ มส.',
  ];
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.room_name,
        r.student_name,
        r.subject,
        r.periodsPerWeek,
        r.maxAbsent,
        r.present_count,
        r.absent_count,
        r.sick_count,
        r.leave_count,
        r.leaveAsAbsent,
        r.effectiveAbsent,
        r.total_periods,
        r.msStatus,
      ]
        .map(esc)
        .join(',')
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="student-subject-attendance.csv"');
  res.send('\uFEFF' + lines.join('\r\n'));
});

export default router;
