import { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  Upload,
  Copy,
  Check,
  Download,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { api } from '../api';

const APPS_SCRIPT_CODE = `function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('_db_backup');
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, backup: null }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var lastRow = sheet.getLastRow();
  var chunks = [];
  for (var r = 1; r <= lastRow; r++) {
    chunks.push(String(sheet.getRange(r, 1).getValue() || ''));
  }
  var raw = chunks.join('');
  try {
    var parsed = JSON.parse(raw);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, backup: parsed }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  function writeTab(name, headers, rows) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    sheet.clearContents();
    var all = [headers].concat(rows);
    if (all.length > 0) {
      sheet.getRange(1, 1, all.length, headers.length).setValues(all);
    }
  }

  writeTab(
    'รายชื่อครู',
    ['username', 'ชื่อ-สกุล', 'กลุ่มสาระฯ', 'ตำแหน่ง', 'อีเมล', 'เบอร์โทร', 'สถานะ'],
    (data.teachers || []).map(function(t) {
      return [t.username, t.full_name, t.subject_group, t.position, t.email, t.phone, t.active ? 'ใช้งาน' : 'ระงับ'];
    })
  );

  writeTab(
    'งานวิชาการ',
    ['ภาคเรียน', 'หมวดหมู่', 'ชื่องาน', 'กำหนดส่ง', 'ความสำคัญ', 'กลุ่มเป้าหมาย', 'ลิงก์อ้างอิง'],
    (data.tasks || []).map(function(t) {
      return [t.academic_term, t.category, t.title, t.due_date, t.priority, t.target_group, t.reference_url];
    })
  );

  writeTab(
    'สถานะส่งงาน',
    ['ภาคเรียน', 'หมวดหมู่', 'ชื่องาน', 'กำหนดส่ง', 'ชื่อครู', 'กลุ่มสาระฯ', 'สถานะ', 'ลิงก์ไฟล์งาน', 'หมายเหตุครู', 'ข้อเสนอแนะวิชาการ'],
    (data.submissions || []).map(function(s) {
      return [s.academic_term, s.category, s.task_title, s.due_date, s.teacher_name, s.subject_group, s.status, s.submission_url, s.teacher_note, s.admin_feedback];
    })
  );

  writeTab(
    'ประกาศวิชาการ',
    ['หัวข้อประกาศ', 'รายละเอียด', 'ปักหมุด', 'วันที่สร้าง'],
    (data.announcements || []).map(function(a) {
      return [a.title, a.content, a.pinned ? 'ปักหมุด' : '', a.created_at];
    })
  );

  writeTab(
    'วันหยุดพิเศษ',
    ['วันที่หยุด', 'เหตุผล'],
    (data.holidays || []).map(function(h) {
      return [h.holiday_date, h.reason];
    })
  );

  // เก็บข้อมูลสำรองสำหรับกู้คืนอัตโนมัติเมื่อ Render รีสตาร์ต (แบ่งเป็นก้อนละ 40,000 ตัวอักษร)
  if (data.backup) {
    var bSheet = ss.getSheetByName('_db_backup') || ss.insertSheet('_db_backup');
    bSheet.clearContents();
    var jsonStr = JSON.stringify(data.backup);
    var chunkSize = 40000;
    var rows = [];
    for (var i = 0; i < jsonStr.length; i += chunkSize) {
      rows.push([jsonStr.slice(i, i + chunkSize)]);
    }
    if (rows.length > 0) {
      bSheet.getRange(1, 1, rows.length, 1).setValues(rows);
    }
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export default function GoogleSheetsView() {
  const [sheetUrl, setSheetUrl] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [envConfigured, setEnvConfigured] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [importSheetUrl, setImportSheetUrl] = useState('');
  const [csvText, setCsvText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .get<{ sheetUrl: string; webhookUrl: string; envConfigured: boolean; lastSyncedAt: string }>(
        '/api/sheets/config'
      )
      .then((res) => {
        setSheetUrl(res.sheetUrl || '');
        setWebhookUrl(res.webhookUrl || '');
        setEnvConfigured(Boolean(res.envConfigured));
        setLastSyncedAt(res.lastSyncedAt || '');
      });
  }, []);

  async function saveConfig() {
    setErrorMsg('');
    setStatusMsg('');
    await api.put('/api/sheets/config', { sheetUrl, webhookUrl });
    setStatusMsg('บันทึกการตั้งค่า Google Sheets เรียบร้อยแล้ว (ระบบจะซิงค์อัตโนมัติทุกครั้งที่มีการแก้ไข)');
  }

  async function handleSync() {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await api.post<{
        syncedAt: string;
        counts: { teachers: number; tasks: number; submissions: number };
      }>('/api/sheets/sync', { webhookUrl });
      setLastSyncedAt(res.syncedAt);
      setStatusMsg(
        `บันทึกข้อมูลลง Google Sheet สำเร็จ! (ครู ${res.counts.teachers} คน, งาน ${res.counts.tasks} รายการ, สถานะส่งงาน ${res.counts.submissions} แถว)`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ซิงค์ข้อมูลไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    if (!window.confirm('ยืนยันการดึงข้อมูลล่าสุดจาก Google Sheet กลับมาทับข้อมูลในระบบตอนนี้?')) return;
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      await api.post('/api/sheets/restore', { webhookUrl });
      setStatusMsg('กู้คืนข้อมูลจาก Google Sheet เรียบร้อยแล้ว! กรุณารีเฟรชหน้าเว็บเพื่อดูข้อมูลล่าสุด');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'กู้คืนข้อมูลไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  async function handleImportTeachers() {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await api.post<{ imported: number; skipped: number }>(
        '/api/sheets/import-teachers',
        { sheetCsvUrl: importSheetUrl, csvText }
      );
      setStatusMsg(`นำเข้ารายชื่อครูสำเร็จ ${res.imported} คน (ข้าม ${res.skipped} แถวที่ซ้ำหรือไม่ครบ)`);
      setCsvText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'นำเข้าข้อมูลไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  function copyScript() {
    navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
            ฐานข้อมูล Google Sheets (ซิงค์อัตโนมัติ 2 ทาง)
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            บันทึกข้อมูลลง Google Sheet อัตโนมัติทุกครั้งที่มีการแก้ไข และกู้คืนข้อมูลอัตโนมัติเมื่อเปิดเซิร์ฟเวอร์บน Render
          </p>
        </div>
        <a
          href="/api/export/csv"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700"
        >
          <Download className="w-4 h-4 text-emerald-600" />
          ดาวน์โหลด CSV ทันที
        </a>
      </div>

      {envConfigured && (
        <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-sm">
          เชื่อมต่อผ่านตัวแปรระบบ <code className="font-semibold">GOOGLE_SHEET_DB_URL</code> บนเซิร์ฟเวอร์เรียบร้อยแล้ว (ข้อมูลจะไม่หายเมื่อ Render รีสตาร์ต)
        </div>
      )}

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Sync to Google Sheets */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="font-bold text-slate-900">1. เชื่อมต่อ Google Sheet เป็นฐานข้อมูลถาวร (5 แท็บ + สำรองอัตโนมัติ)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              สร้างแท็บ <b>รายชื่อครู</b>, <b>งานวิชาการ</b>, <b>สถานะส่งงาน</b>, <b>ประกาศวิชาการ</b> และ <b>วันหยุดพิเศษ</b> ใน Google Sheet ของคุณโดยตรง
            </p>
          </div>
          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              เปิด Google Sheet ของโรงเรียน
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ลิงก์ Google Sheet ของโรงเรียน (เก็บไว้เปิดดูเร็วๆ)
            </label>
            <input
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              ลิงก์ Google Apps Script Web App (สำหรับบันทึก/กู้คืนข้อมูล)
            </label>
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={saveConfig}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
          >
            บันทึกลิงก์
          </button>
          <button
            disabled={busy || !webhookUrl}
            onClick={handleSync}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            บันทึกลง Google Sheet เดี๋ยวนี้
          </button>
          <button
            disabled={busy || !webhookUrl}
            onClick={handleRestore}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-700 border border-indigo-200 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            โหลดข้อมูลกลับจาก Google Sheet
          </button>
          {lastSyncedAt && (
            <span className="text-xs text-slate-500">
              บันทึกล่าสุด: {new Date(lastSyncedAt).toLocaleString('th-TH')}
            </span>
          )}
        </div>

        <details open className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 text-xs">
          <summary className="font-semibold text-slate-700 cursor-pointer">
            วิธีตั้งค่า Google Apps Script (ทำครั้งเดียว ใช้ได้ทั้งบนเครื่องและ Render 24 ชม.)
          </summary>
          <ol className="list-decimal pl-5 space-y-1 text-slate-600 mt-2.5 mb-3">
            <li>สร้างหรือเปิด Google Sheet เปล่าสำหรับเก็บฐานข้อมูลโรงเรียน → เมนู <b>ส่วนขยาย (Extensions)</b> → <b>Apps Script</b></li>
            <li>ลบโค้ดเดิมออก แล้ววางโค้ดด้านล่างลงไป กดบันทึก</li>
            <li>กดปุ่ม <b>ทำให้ใช้งานได้ (Deploy)</b> → <b>การทำให้ใช้งานได้รายการใหม่</b> → เลือกประเภท <b>เว็บแอป (Web app)</b></li>
            <li>ตั้งค่าผู้มีสิทธิ์เข้าถึงเป็น <b>ทุกคน (Anyone)</b> แล้วคัดลอก URL (ลงท้ายด้วย <code className="bg-white px-1 rounded">/exec</code>)</li>
            <li>นำ URL มาวางในช่องด้านบน และนำไปใส่ในค่า <b>GOOGLE_SHEET_DB_URL</b> บน Render เพื่อให้ข้อมูลอยู่ถาวรตลอดไปครับ</li>
          </ol>
          <div className="relative">
            <button
              onClick={copyScript}
              className="absolute right-2 top-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'คัดลอกแล้ว' : 'คัดลอกโค้ด'}
            </button>
            <pre className="bg-slate-900 text-slate-100 p-3 rounded-xl overflow-x-auto text-[11px] leading-relaxed max-h-72">
              {APPS_SCRIPT_CODE}
            </pre>
          </div>
        </details>
      </div>

      {/* Import Teachers from Google Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
        <div>
          <h3 className="font-bold text-slate-900">2. นำเข้ารายชื่อครูจาก Google Sheet</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            คอลัมน์เรียงตามลำดับ:{' '}
            <code className="bg-slate-100 px-1.5 py-0.5 rounded">
              username, ชื่อ-สกุล, กลุ่มสาระฯ, ตำแหน่ง, อีเมล, เบอร์โทร, รหัสผ่าน(ไม่บังคับ)
            </code>
          </p>
        </div>

        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              วางลิงก์ Google Sheet (เปิดแชร์แบบทุกคนที่มีลิงก์ดูได้)
            </label>
            <input
              value={importSheetUrl}
              onChange={(e) => setImportSheetUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              หรือวางข้อมูล CSV โดยตรง
            </label>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`username,full_name,subject_group,position,email,phone,password\nnattapong,นายณัฐพงศ์ ใจดี,คณิตศาสตร์,ครูผู้ช่วย,nat@school.ac.th,081-222-3333,123456`}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 font-mono text-xs"
            />
          </div>
          <button
            disabled={busy || (!importSheetUrl && !csvText)}
            onClick={handleImportTeachers}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            นำเข้ารายชื่อครูเข้าสู่ระบบ
          </button>
        </div>
      </div>
    </div>
  );
}
