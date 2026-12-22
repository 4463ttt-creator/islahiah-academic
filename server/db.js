import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, '..', 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'academic.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'teacher')),
    subject_group TEXT NOT NULL,
    position TEXT NOT NULL DEFAULT 'ครูผู้สอน',
    email TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS academic_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    category TEXT NOT NULL,
    academic_term TEXT NOT NULL DEFAULT '2/2569',
    due_date TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('high', 'normal', 'low')),
    target_group TEXT NOT NULL DEFAULT 'ALL',
    reference_url TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES academic_tasks(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'in_progress', 'submitted', 'revision', 'approved')),
    submission_url TEXT DEFAULT '',
    teacher_note TEXT DEFAULT '',
    admin_feedback TEXT DEFAULT '',
    submitted_at TEXT,
    reviewed_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(task_id, teacher_id)
  );

  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function hashSeedPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function seedInitialData() {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM users').get();
  if (count.cnt > 0) return;

  const insertUser = db.prepare(
    `INSERT INTO users (username, password_hash, full_name, role, subject_group, position, email, phone)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const adminRes = insertUser.run(
    '4463ttt@gmail.com',
    hashSeedPassword('admin1234'),
    'นายเตาเพชร มะแซ',
    'admin',
    'ฝ่ายวิชาการ',
    'หัวหน้างานวิชาการ / ประจำชั้น 2/1',
    '4463ttt@gmail.com',
    '0640247625'
  );
  const adminId = Number(adminRes.lastInsertRowid);

  // [username(Gmail/phone), full_name, subject_group, position, secondary_email, phone]
  const realTeachers = [
    ['sonsamara@gmail.com', 'นายมะหาซัง สามารอ', 'วิทยาศาสตร์และเทคโนโลยี', 'ครูประจำชั้น 1/2', 'sonsamara@gmail.com', '0848544914'],
    ['fikron.bts@gmail.com', 'นายฟิกรอน สาและ', 'วิทยาศาสตร์และเทคโนโลยี', 'ครูประจำชั้น 5/1', 'fikron.bts@gmail.com', '0843208820'],
    ['nigthblack6@gmail.com', 'นายมันโซร ดอเลาะ', 'ภาษาไทย', 'ครูประจำชั้น 6/1', 'zaza12341@hotmail.com', '0960080668'],
    ['century2544@gmail.com', 'นายศตวรรษ มูหนะ', 'ภาษาต่างประเทศ', 'ครูประจำชั้น 3/1', 'century2544@gmail.com', '0630608969'],
    ['fadillwork123@gmail.com', 'นายฟาฎิล ดะเลง', 'สังคมศึกษาฯ', 'ครูประจำชั้น 1/5', 'fadill.26714@gmail.com', '0622378300'],
    ['nurdeenhasanee@gmail.com', 'นายมูฮำหมัดนูรดีน ฮะสะนี', 'สุขศึกษาและพลศึกษา', 'ครูประจำชั้น 4/2', 'nurdeenhasanee@gmail.com', '0924167262'],
    ['heng10774@gmail.com', 'นายอิบรอเฮง ดือราแม', 'การงานอาชีพ', 'ครูประจำชั้น 3/3', 'heng10774@gmail.com', '0817679487'],
    ['fadelll2545@gmail.com', 'นายฟาฎิล แนปิแน', 'สังคมศึกษาฯ', 'ครูประจำชั้น 1/3', 'fadelll2545@gmail.com', '0635910837'],
    ['abdullohbuto@gmail.com', 'นายอับดุลเลาะ บือโต', 'คณิตศาสตร์', 'ครูประจำชั้น 3/2', '406413002@yru.ac.th', '0807074587'],
    ['gobangf7@gmail.com', 'นายพงค์พินิจ วิเชียรทอง', 'ภาษาไทย', 'ครูประจำชั้น 2/2', 'gobangf7@gmail.com', '0832788828'],
    ['phasri2547@gmail.com', 'นายภัซรีย์ ลาเต๊ะ', 'คณิตศาสตร์', 'ครูประจำชั้น 4/1', 'phasri2547@gmail.com', '0801592766'],
    ['abdulbar4403@gmail.com', 'นายอับดุลบาร์ ยูนุ๊', 'ศิลปะ', 'ครูประจำชั้น 2/3', 'abdulbar4403@gmail.com', '0966514403'],
    ['conanlee.6670@gmail.com', 'นายอาลี บือราเฮง', 'สังคมศึกษาฯ', 'ครูประจำชั้น 2/4', 'conanlee.6670@gmail.com', '0661126670'],
    ['lutfee4810@gmail.com', 'นายลุตฟี สะแต', 'คณิตศาสตร์', 'ครูประจำชั้น 1/1', 'lutfee4810@gmail.com', '0611794810'],
    ['ihsan.mengwa003@gmail.com', 'นายอิห์ซาน เม็งวา', 'ภาษาไทย', 'ครูประจำชั้น 1/4', '406202028@yru.ac.th', '0937720945'],
    ['0828227010', 'นายรอมลี มะลี', 'วิทยาศาสตร์และเทคโนโลยี', 'ครูพิเศษ', '', '0828227010'],
    ['0965296970', 'นายมูวัฟฟากูน บูงอตาหยง', 'ภาษาต่างประเทศ', 'ครูพิเศษ', '', '0965296970'],
  ];

  const teacherIds = {};
  for (const [username, fullName, group, position, email, phone] of realTeachers) {
    const res = insertUser.run(
      username,
      hashSeedPassword('123456'),
      fullName,
      'teacher',
      group,
      position,
      email,
      phone
    );
    teacherIds[username] = Number(res.lastInsertRowid);
  }

  const insertTask = db.prepare(
    `INSERT INTO academic_tasks (title, description, category, academic_term, due_date, priority, target_group, reference_url, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const tasks = [
    [
      'ส่งแผนการจัดการเรียนรู้ ภาคเรียนที่ 2/2569',
      'ส่งไฟล์แผนการสอนรายวิชาที่รับผิดชอบในรูปแบบ PDF หรือ Google Drive พร้อมหน้าปกอนุมัติแผน',
      'แผนการสอน',
      '2/2569',
      '2026-12-25',
      'high',
      'ALL',
      'https://drive.google.com',
    ],
    [
      'ส่งต้นฉบับข้อสอบกลางภาค 2/2569',
      'ส่งข้อสอบพร้อมตารางวิเคราะห์ข้อสอบ (Test Blueprint) และเฉลย เพื่อตรวจสอบก่อนจัดพิมพ์',
      'ข้อสอบ/วัดผล',
      '2/2569',
      '2026-12-28',
      'high',
      'ALL',
      'https://drive.google.com',
    ],
    [
      'สรุปรายงานการวิเคราะห์ผู้เรียนรายบุคคล',
      'บันทึกข้อมูลผลการวิเคราะห์ผู้เรียนรายห้องเพื่อประกอบการนิเทศภายใน',
      'หลักสูตร/โครงสร้างรายวิชา',
      '2/2569',
      '2026-12-23',
      'normal',
      'ALL',
      '',
    ],
    [
      'บันทึกผลการนิเทศการสอนและกิจกรรม PLC รอบที่ 1',
      'อัปโหลดภาพถ่ายและบันทึกสรุปวง PLC ของกลุ่มสาระการเรียนรู้',
      'นิเทศการสอน/PLC',
      '2/2569',
      '2027-01-08',
      'normal',
      'ALL',
      '',
    ],
    [
      'ส่งรายชื่อนักเรียนแข่งขันทักษะวิทยาศาสตร์-เทคโนโลยี',
      'แจ้งรายชื่อนักเรียนตัวแทนและครูผู้ฝึกซ้อมระดับเขตพื้นที่การศึกษา',
      'โครงการวิชาการ',
      '2/2569',
      '2027-01-12',
      'low',
      'วิทยาศาสตร์และเทคโนโลยี',
      '',
    ],
  ];

  const taskIds = [];
  for (const t of tasks) {
    const res = insertTask.run(...t, adminId);
    taskIds.push(Number(res.lastInsertRowid));
  }

  const insertSub = db.prepare(
    `INSERT OR IGNORE INTO submissions (task_id, teacher_id, status) VALUES (?, ?, 'pending')`
  );

  for (let i = 0; i < taskIds.length; i++) {
    const taskId = taskIds[i];
    const targetGroup = tasks[i][6];
    for (const [username, , group] of realTeachers) {
      if (targetGroup === 'ALL' || targetGroup === group) {
        insertSub.run(taskId, teacherIds[username]);
      }
    }
  }

  const insertAnnouncement = db.prepare(
    `INSERT INTO announcements (title, content, pinned, created_by) VALUES (?, ?, ?, ?)`
  );
  insertAnnouncement.run(
    'แจ้งกำหนดการส่งแผนการสอนและข้อสอบกลางภาค ภาคเรียนที่ 2/2569',
    'ขอความร่วมมือคุณครูทุกท่านอัปโหลดลิงก์แผนการสอนภายในวันที่ 25 ธ.ค. 2569 และส่งต้นฉบับข้อสอบกลางภาคภายในวันที่ 28 ธ.ค. 2569 เพื่อให้งานวิชาการดำเนินการตรวจทานและจัดพิมพ์ได้ทันกำหนดครับ',
    1,
    adminId
  );
  insertAnnouncement.run(
    'คู่มือการใช้งานระบบติดตามงานวิชาการสำหรับคุณครู',
    'คุณครูสามารถเข้าสู่ระบบเพื่อดูรายการงานที่ได้รับมอบหมาย แนบลิงก์ไฟล์งานจาก Google Drive และติดตามผลการตรวจจากฝ่ายวิชาการได้ทันที หากมีข้อสงสัยติดต่อห้องวิชาการได้ตลอดเวลาครับ',
    0,
    adminId
  );
}

seedInitialData();

export default db;
