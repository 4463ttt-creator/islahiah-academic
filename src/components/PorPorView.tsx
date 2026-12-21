import { useEffect, useState, type FormEvent } from 'react';
import {
  FileCheck2,
  RefreshCw,
  Search,
  ExternalLink,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { User } from '../types';

interface PorPorFile {
  id: number;
  sheet_id: string;
  file_name: string;
  room_name: string;
  subject_name: string;
  teacher_name: string;
  term: string;
  status: 'completed' | 'in_progress' | 'not_started' | 'unknown';
  total_students: number;
  passed_count: number;
  grade_0_count: number;
  grade_r_count: number;
  grade_ms_count: number;
  char_evaluated: number;
  read_evaluated: number;
  last_checked_at: string | null;
  error_msg: string;
}

interface PorPorData {
  overall: {
    total_files: number;
    completed_count: number;
    in_progress_count: number;
    not_started_count: number;
    unknown_count: number;
    last_checked_at: string | null;
  };
  rooms: string[];
  files: PorPorFile[];
}

const PORPOR_STATUS_META = {
  completed: {
    label: 'เสร็จสมบูรณ์',
    cls: 'bg-emerald-100 text-emerald-800',
    icon: CheckCircle2,
  },
  in_progress: {
    label: 'กำลังกรอก / ไม่ครบ',
    cls: 'bg-amber-100 text-amber-800',
    icon: Clock,
  },
  not_started: {
    label: 'ยังไม่กรอก',
    cls: 'bg-rose-100 text-rose-700',
    icon: AlertCircle,
  },
  unknown: {
    label: 'รอตรวจสอบ',
    cls: 'bg-slate-100 text-slate-600',
    icon: Clock,
  },
};

export default function PorPorView({ user }: { user: User }) {
  const [data, setData] = useState<PorPorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');

  const [roomFilter, setRoomFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // Add file form
  const [newRoom, setNewRoom] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newTeacher, setNewTeacher] = useState('');
  const [newUrl, setNewUrl] = useState('');

  async function load(autoSyncIfNeeded = false) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (roomFilter !== 'ALL') qs.set('room', roomFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());

      const res = await api.get<PorPorData>(`/api/porpor?${qs.toString()}`);
      setData(res);

      if (autoSyncIfNeeded && !res.overall.last_checked_at && res.overall.total_files > 0) {
        await handleSync();
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomFilter, statusFilter, search]);

  async function handleSync() {
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await api.post<{ total: number; checked: number; failed: number }>('/api/porpor/sync');
      setSyncMsg(
        `ตรวจสอบไฟล์ ปพ.ออนไลน์ สำเร็จ ${res.checked}/${res.total} ไฟล์` +
          (res.failed > 0 ? ` (อ่านไม่ได้ ${res.failed} ไฟล์ — ตรวจสอบสิทธิ์แชร์ไฟล์)` : '')
      );
      await load(false);
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : 'ตรวจสอบไม่สำเร็จ');
    } finally {
      setSyncing(false);
    }
  }

  async function handleAddFile(e: FormEvent) {
    e.preventDefault();
    if (!newRoom.trim() || !newSubject.trim() || !newUrl.trim()) return;
    await api.post('/api/porpor/files', {
      room_name: newRoom.trim(),
      subject_name: newSubject.trim(),
      teacher_name: newTeacher.trim(),
      sheet_url: newUrl.trim(),
    });
    setNewRoom('');
    setNewSubject('');
    setNewTeacher('');
    setNewUrl('');
    await handleSync();
  }

  async function handleDelete(id: number, name: string) {
    if (!window.confirm(`ยืนยันการลบ "${name}" ออกจากรายการติดตาม?`)) return;
    await api.del(`/api/porpor/files/${id}`);
    await load(false);
  }

  const pct =
    data && data.overall.total_files > 0
      ? Math.round((data.overall.completed_count / data.overall.total_files) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileCheck2 className="w-6 h-6 text-indigo-600" />
            ติดตามการทำ ปพ.ออนไลน์ (ปพ.5)
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            ตรวจสอบสถานะการกรอกเกรด คุณลักษณะอันพึงประสงค์ และการอ่าน คิดวิเคราะห์ จากแท็บ &ldquo;ปก&rdquo; โดยตรง
          </p>
        </div>
        <button
          disabled={syncing}
          onClick={handleSync}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white shadow-sm cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'กำลังตรวจไฟล์ ปพ.5...' : 'ตรวจสอบ ปพ.ออนไลน์ ล่าสุด'}
        </button>
      </div>

      {syncMsg && (
        <div className="px-4 py-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-sm">
          {syncMsg}
        </div>
      )}

      {/* Summary Cards */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
            <div className="text-xs text-slate-500">ความคืบหน้า ปพ.5</div>
            <div className="text-2xl font-bold text-indigo-700 mt-1">{pct}%</div>
            <div className="text-xs text-slate-500 mt-0.5">
              เสร็จแล้ว {data.overall.completed_count} / {data.overall.total_files} วิชา
            </div>
          </div>

          <button
            onClick={() => setStatusFilter(statusFilter === 'completed' ? 'ALL' : 'completed')}
            className={`text-left bg-white rounded-2xl border shadow-sm p-4 cursor-pointer transition ${
              statusFilter === 'completed' ? 'border-emerald-500 ring-2 ring-emerald-200' : 'border-emerald-200/80'
            }`}
          >
            <div className="text-xs text-emerald-700 font-semibold">เสร็จสมบูรณ์</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {data.overall.completed_count} วิชา
            </div>
            <div className="text-xs text-slate-500 mt-0.5">กรอกเกรด + คุณลักษณะครบ</div>
          </button>

          <button
            onClick={() => setStatusFilter(statusFilter === 'in_progress' ? 'ALL' : 'in_progress')}
            className={`text-left bg-white rounded-2xl border shadow-sm p-4 cursor-pointer transition ${
              statusFilter === 'in_progress' ? 'border-amber-500 ring-2 ring-amber-200' : 'border-amber-200/80'
            }`}
          >
            <div className="text-xs text-amber-700 font-semibold">กำลังกรอก / ยังไม่ครบ</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">
              {data.overall.in_progress_count} วิชา
            </div>
            <div className="text-xs text-slate-500 mt-0.5">กรอกบางส่วนหรือยังขาดประเมิน</div>
          </button>

          <button
            onClick={() => setStatusFilter(statusFilter === 'not_started' ? 'ALL' : 'not_started')}
            className={`text-left bg-white rounded-2xl border shadow-sm p-4 cursor-pointer transition ${
              statusFilter === 'not_started' ? 'border-rose-500 ring-2 ring-rose-200' : 'border-rose-200/80'
            }`}
          >
            <div className="text-xs text-rose-700 font-semibold">ยังไม่กรอก</div>
            <div className="text-2xl font-bold text-rose-600 mt-1">
              {data.overall.not_started_count} วิชา
            </div>
            <div className="text-xs text-slate-500 mt-0.5">คลิกเพื่อกรองวิชาที่ยังไม่ทำ</div>
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อวิชา หรือ ชื่อครูผู้สอน..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">ทุกห้องเรียน</option>
          {data?.rooms.map((r) => (
            <option key={r} value={r}>
              ห้อง {r}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
        >
          <option value="ALL">ทุกสถานะ</option>
          <option value="not_started">ยังไม่กรอก</option>
          <option value="in_progress">กำลังกรอก / ไม่ครบ</option>
          <option value="completed">เสร็จสมบูรณ์</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
        {loading && !data ? (
          <div className="p-10 text-center text-slate-500">กำลังโหลดรายการ ปพ.ออนไลน์...</div>
        ) : !data || data.files.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">ไม่พบรายการ ปพ.ออนไลน์ ตามเงื่อนไข</div>
        ) : (
          <table className="w-full text-sm min-w-[820px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="text-center p-3.5 font-semibold w-16">ห้อง</th>
                <th className="text-left p-3.5 font-semibold">รายวิชา</th>
                <th className="text-left p-3.5 font-semibold">ครูผู้สอน</th>
                <th className="text-center p-3.5 font-semibold">ผลการเรียน (ผ่าน / 0 / ร / มส)</th>
                <th className="text-center p-3.5 font-semibold">คุณลักษณะฯ</th>
                <th className="text-center p-3.5 font-semibold">สถานะ</th>
                <th className="text-right p-3.5 font-semibold">เปิดไฟล์</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.files.map((f) => {
                const meta = PORPOR_STATUS_META[f.status] || PORPOR_STATUS_META.unknown;
                const Icon = meta.icon;
                return (
                  <tr key={f.id} className="hover:bg-slate-50/70">
                    <td className="p-3 text-center font-bold text-indigo-700">{f.room_name}</td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900">{f.subject_name}</div>
                      <div className="text-[11px] text-slate-400">เทอม {f.term}</div>
                      {f.error_msg && (
                        <div className="text-[11px] text-rose-600 mt-0.5">{f.error_msg}</div>
                      )}
                    </td>
                    <td className="p-3 text-xs text-slate-700">{f.teacher_name || '—'}</td>
                    <td className="p-3 text-center text-xs whitespace-nowrap">
                      {f.total_students > 0 ? (
                        <span>
                          <b className="text-emerald-700">{f.passed_count}</b>
                          <span className="text-slate-400">/{f.total_students}</span>
                          {' • '}
                          <span className="text-rose-600">0:{f.grade_0_count}</span>
                          {' • '}
                          <span className="text-amber-700">ร:{f.grade_r_count}</span>
                          {' • '}
                          <span className="text-slate-600">มส:{f.grade_ms_count}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="p-3 text-center text-xs">
                      {f.total_students > 0 ? (
                        <span
                          className={
                            f.char_evaluated >= f.total_students
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {f.char_evaluated}/{f.total_students}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${meta.cls}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {meta.label}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={`https://docs.google.com/spreadsheets/d/${f.sheet_id}/edit`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-teal-50 text-teal-700 hover:bg-teal-100"
                        >
                          เปิด ปพ. <ExternalLink className="w-3 h-3" />
                        </a>
                        {user.role === 'admin' && (
                          <button
                            onClick={() => handleDelete(f.id, f.file_name)}
                            className="p-1 text-slate-300 hover:text-rose-600 cursor-pointer"
                            title="ลบรายการ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Admin: Add additional PorPor sheet */}
      {user.role === 'admin' && (
        <details className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 text-sm">
          <summary className="font-semibold text-slate-700 cursor-pointer">
            + เพิ่มลิงก์ไฟล์ ปพ.ออนไลน์ เพิ่มเติม
          </summary>
          <form onSubmit={handleAddFile} className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              required
              value={newRoom}
              onChange={(e) => setNewRoom(e.target.value)}
              placeholder="ห้อง เช่น 1/2"
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              required
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="รายวิชา เช่น ภาษาไทย"
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              value={newTeacher}
              onChange={(e) => setNewTeacher(e.target.value)}
              placeholder="ชื่อครู (เว้นว่างได้)"
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <input
              required
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="ลิงก์ Google Sheet ปพ.5"
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="submit"
              className="sm:col-span-2 lg:col-span-4 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              เพิ่มและตรวจสอบทันที
            </button>
          </form>
        </details>
      )}
    </div>
  );
}
