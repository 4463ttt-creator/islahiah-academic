import { Router } from 'express';
import db from '../db.js';
import { hashPassword, requireAdmin, requireAuth } from '../auth.js';
import { getSheetWebhookUrl, pushAllToSheet, restoreFromSheetIfConfigured } from '../sheetStore.js';

const router = Router();

db.exec(`
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function getSetting(key) {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key);
  return row ? row.value : '';
}

function setSetting(key, value) {
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, String(value ?? ''));
}

router.get('/config', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    sheetUrl: getSetting('google_sheet_url'),
    webhookUrl: getSheetWebhookUrl(),
    envConfigured: Boolean(process.env.GOOGLE_SHEET_DB_URL),
    lastSyncedAt: getSetting('google_last_synced_at'),
  });
});

router.put('/config', requireAuth, requireAdmin, (req, res) => {
  const { sheetUrl = '', webhookUrl = '' } = req.body || {};
  setSetting('google_sheet_url', String(sheetUrl).trim());
  setSetting('google_webhook_url', String(webhookUrl).trim());
  res.json({
    ok: true,
    sheetUrl: getSetting('google_sheet_url'),
    webhookUrl: getSheetWebhookUrl(),
    envConfigured: Boolean(process.env.GOOGLE_SHEET_DB_URL),
    lastSyncedAt: getSetting('google_last_synced_at'),
  });
});

router.post('/sync', requireAuth, requireAdmin, async (req, res) => {
  const webhookUrl = String(req.body?.webhookUrl || getSheetWebhookUrl()).trim();
  if (!webhookUrl || !webhookUrl.startsWith('https://')) {
    return res.status(400).json({ error: 'กรุณาระบุลิงก์ Google Apps Script Web App ที่ขึ้นต้นด้วย https://' });
  }

  setSetting('google_webhook_url', webhookUrl);

  try {
    const result = await pushAllToSheet(webhookUrl);
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

router.post('/restore', requireAuth, requireAdmin, async (req, res) => {
  const webhookUrl = String(req.body?.webhookUrl || getSheetWebhookUrl()).trim();
  if (webhookUrl && webhookUrl.startsWith('https://')) {
    setSetting('google_webhook_url', webhookUrl);
  }
  const restored = await restoreFromSheetIfConfigured();
  if (!restored) {
    return res.status(400).json({ error: 'ไม่พบข้อมูลสำรองใน Google Sheet หรือเชื่อมต่อไม่สำเร็จ' });
  }
  res.json({ ok: true });
});

// Simple CSV parser that handles quoted fields
function parseCsvLines(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];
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
  return rows.filter((r) => r.some((cell) => cell !== ''));
}

// Import teachers from pasted CSV or Google Sheet CSV URL
// Expected columns: username, full_name, subject_group, position, email, phone, password(optional)
router.post('/import-teachers', requireAuth, requireAdmin, async (req, res) => {
  const { csvText = '', sheetCsvUrl = '' } = req.body || {};
  let rawCsv = String(csvText).trim();

  if (!rawCsv && sheetCsvUrl) {
    try {
      let url = String(sheetCsvUrl).trim();
      const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (match && !url.includes('export?format=csv')) {
        const gidMatch = url.match(/gid=([0-9]+)/);
        const gid = gidMatch ? gidMatch[1] : '0';
        url = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv&gid=${gid}`;
      }
      const resp = await fetch(url);
      if (!resp.ok) {
        return res.status(400).json({ error: 'ไม่สามารถดึงข้อมูลจากลิงก์ Google Sheet ได้ (กรุณาเปิดแชร์แบบ "ทุกคนที่มีลิงก์อ่านได้")' });
      }
      rawCsv = await resp.text();
    } catch (err) {
      return res.status(400).json({ error: `ดึงลิงก์ไม่สำเร็จ: ${err instanceof Error ? err.message : String(err)}` });
    }
  }

  if (!rawCsv) {
    return res.status(400).json({ error: 'กรุณาวางข้อมูล CSV หรือระบุลิงก์ Google Sheet' });
  }

  const rows = parseCsvLines(rawCsv.replace(/^\uFEFF/, ''));
  if (rows.length < 2) {
    return res.status(400).json({ error: 'ไม่พบแถวข้อมูลใน CSV (ต้องมีแถวหัวตารางและข้อมูลอย่างน้อย 1 แถว)' });
  }

  let imported = 0;
  let skipped = 0;

  const insertUser = db.prepare(
    `INSERT OR IGNORE INTO users (username, password_hash, full_name, role, subject_group, position, email, phone)
     VALUES (?, ?, ?, 'teacher', ?, ?, ?, ?)`
  );
  const insertSub = db.prepare(
    `INSERT OR IGNORE INTO submissions (task_id, teacher_id, status) VALUES (?, ?, 'pending')`
  );

  for (let i = 1; i < rows.length; i++) {
    const [username, fullName, subjectGroup, position = 'ครูผู้สอน', email = '', phone = '', password = ''] = rows[i];
    if (!username || !fullName || !subjectGroup) {
      skipped++;
      continue;
    }
    const cleanUsername = username.trim().toLowerCase();
    const pwd = password && password.length >= 6 ? password : '123456';
    const result = insertUser.run(
      cleanUsername,
      hashPassword(pwd),
      fullName.trim(),
      subjectGroup.trim(),
      position.trim() || 'ครูผู้สอน',
      email.trim(),
      phone.trim()
    );
    if (result.changes > 0) {
      const newId = Number(result.lastInsertRowid);
      const tasks = db
        .prepare(`SELECT id FROM academic_tasks WHERE target_group = 'ALL' OR target_group = ?`)
        .all(subjectGroup.trim());
      for (const t of tasks) {
        insertSub.run(t.id, newId);
      }
      imported++;
    } else {
      skipped++;
    }
  }

  res.json({ ok: true, imported, skipped });
});

export default router;
