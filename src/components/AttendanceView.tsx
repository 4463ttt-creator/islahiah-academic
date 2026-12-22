import { useEffect, useState, type FormEvent } from 'react';
import {
  RefreshCw,
  UserCheck,
  Search,
  ExternalLink,
  Calendar,
  School,
  ListChecks,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api } from '../api';
import { formatThaiDate, type User } from '../types';

interface AttendanceSummary {
  overall: {
    total_checks: number;
    total_teachers: number;
    active_rooms: number;
    total_rooms: number;
    latest_date: string | null;
    last_synced_at: string | null;
  };
  byTeacher: Array<{
    teacher_name: string;
    check_count: number;
    rooms_count: number;
    days_count: number;
    rooms_list: string;
    subjects_list: string;
    last_date: string;
    last_timestamp: string;
  }>;
  byRoom: Array<{
    id: number;
    room_name: string;
    sheet_id: string;
    sheet_name: string;
    last_synced_at: string | null;
    check_count: number;
    teachers_count: number;
    days_count: number;
    last_date: string | null;
    last_timestamp: string | null;
  }>;
  logs: Array<{
    id: number;
    room_name: string;
    timestamp_raw: string;
    check_date: string;
    day_of_week: string;
    period: string;
    subject: string;
    teacher_name: string;
    present_count: number;
    absent_count: number;
    sick_count: number;
    leave_count: number;
    total_students: number;
  }>;
  availableDates: Array<{ check_date: string; cnt: number }>;
}

interface MissedDetail {
  date: string;
  day_of_week: string;
  period: string;
  room_name: string;
  subject: string;
  teacher_short: string;
  teacher_full: string;
}

interface ComplianceData {
  mode: 'single_date' | 'all_dates';
  selectedDate: string | null;
  dayOfWeek: string | null;
  selectedHolidayReason: string | null;
  evaluatedDatesCount: number;
  skippedLowActivityDates: Array<{ date: string; count: number }>;
  holidays: Array<{ id: number; holiday_date: string; reason: string }>;
  overall: {
    expected_slots: number;
    checked_slots: number;
    missed_slots: number;
    compliance_rate: number;
    incomplete_teachers: number;
    total_scheduled_teachers: number;
  };
  byTeacher: Array<{
    teacher_short: string;
    teacher_full: string;
    expected: number;
    checked: number;
    missed: number;
    rate: number;
    missed_details: MissedDetail[];
  }>;
  missedSlots: MissedDetail[];
}

export default function AttendanceView({ user }: { user: User }) {
  const [data, setData] = useState<AttendanceSummary | null>(null);
  const [compliance, setCompliance] = useState<ComplianceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [subTab, setSubTab] = useState<'compliance' | 'teachers' | 'rooms' | 'logs'>('compliance');
  const [expandedTeacher, setExpandedTeacher] = useState<string | null>(null);
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);

  const [dateFilter, setDateFilter] = useState('');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');

  const [newRoom, setNewRoom] = useState('');
  const [newSheetUrl, setNewSheetUrl] = useState('');
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayReason, setHolidayReason] = useState('');

  async function loadAll(autoSyncIfEmpty = false) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (dateFilter) qs.set('date', dateFilter);
      if (roomFilter !== 'ALL') qs.set('room', roomFilter);
      if (searchText.trim()) qs.set('teacher', searchText.trim());
      const qStr = qs.toString();

      const [sumRes, compRes] = await Promise.all([
        api.get<AttendanceSummary>(`/api/attendance/summary?${qStr}`),
        api.get<ComplianceData>(`/api/attendance/compliance?${qStr}`),
      ]);
      setData(sumRes);
      setCompliance(compRes);

      if (autoSyncIfEmpty && !sumRes.overall.last_synced_at) {
        await handleSync();
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadAll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFilter, roomFilter, searchText]);

  async function handleSync() {
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await api.post<{
        syncedRooms: number;
        totalRooms: number;
        totalRecords: number;
        errors: Array<{ room: string; error: string }>;
      }>('/api/attendance/sync');
      setSyncMsg(
        `ดึงข้อมูลเช็คชื่อสำเร็จ ${res.syncedRooms}/${res.totalRooms} ห้อง รวมทั้งหมด ${res.totalRecords.toLocaleString()} รายการ` +
          (res.errors.length > 0 ? ` (มีข้อผิดพลาด ${res.errors.length} ห้อง)` : '')
      );
      await loadAll(false);
    } catch (err) {
      setSyncMsg(err instanceof Error ? err.message : 'ดึงข้อมูลไม่สำเร็จ');
    } finally {
      setSyncing(false);
    }
  }

  async function handleAddSheet(e: FormEvent) {
    e.preventDefault();
    if (!newRoom.trim() || !newSheetUrl.trim()) return;
    await api.post('/api/attendance/sheets', {
      room_name: newRoom.trim(),
      sheet_url: newSheetUrl.trim(),
    });
    setNewRoom('');
    setNewSheetUrl('');
    await handleSync();
  }

  async function handleDeleteSheet(id: number, roomName: string) {
    if (!window.confirm(`ยืนยันการลบชีตเช็คชื่อห้อง ${roomName} ออกจากรายการติดตาม?`)) return;
    await api.del(`/api/attendance/sheets/${id}`);
    await loadAll(false);
  }

  async function handleAddHoliday(e: FormEvent) {
    e.preventDefault();
    if (!holidayDate) return;
    await api.post('/api/attendance/holidays', {
      holiday_date: holidayDate,
      reason: holidayReason.trim() || 'วันหยุดพิเศษ / งดการเรียนการสอน',
    });
    setHolidayDate('');
    setHolidayReason('');
    await loadAll(false);
  }

  async function markDateAsHoliday(dateStr: string) {
    const reason = window.prompt(
      `ตั้งวันที่ ${formatThaiDate(dateStr)} เป็นวันหยุด / งดการเรียนการสอน\nระบุเหตุผล:`,
      'วันหยุดพิเศษ / กิจกรรมโรงเรียน'
    );
    if (reason === null) return;
    await api.post('/api/attendance/holidays', { holiday_date: dateStr, reason });
    await loadAll(false);
  }

  async function handleDeleteHoliday(id: number) {
    await api.del(`/api/attendance/holidays/${id}`);
    await loadAll(false);
  }

  const isTeacher = user.role === 'teacher';

  const displayedComplianceTeachers = (compliance?.byTeacher || []).filter(
    (t) => !onlyIncomplete || t.missed > 0
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-6 h-6 text-indigo-600" />
            {isTeacher
              ? `การเช็คชื่อของฉัน — ${user.full_name}`
              : 'ติดตามการเช็คชื่อของครู (เทียบตารางสอนจริง)'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {isTeacher
              ? 'แสดงเฉพาะคาบสอนและประวัติการเช็คชื่อของคุณครูเทียบตารางสอนจริง • นับตั้งแต่วันที่ 18 พ.ย. 2569 เป็นต้นไป'
              : 'โรงเรียนอิสลาฮียะห์ • ชีตเช็คชื่อเทอม 2 (16 ห้อง) เทียบตารางสอนจริง • นับตั้งแต่วันที่ 18 พ.ย. 2569 เป็นต้นไป'}
          </p>
        </div>
        <button
          disabled={syncing}
          onClick={handleSync}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white shadow-sm cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? 'กำลังดึงข้อมูล 16 ห้อง...' : 'ดึงข้อมูลล่าสุดจาก Google Sheets'}
        </button>
      </div>

      {syncMsg && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {syncMsg}
        </div>
      )}

      {/* Summary Cards */}
      {compliance && data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
            <div className="text-xs text-slate-500">ความครบถ้วนตามตารางสอน</div>
            <div className="text-2xl font-bold text-indigo-700 mt-1">
              {compliance.overall.compliance_rate}%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              เช็คแล้ว {compliance.overall.checked_slots.toLocaleString()} /{' '}
              {compliance.overall.expected_slots.toLocaleString()} คาบ
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-rose-200/80 shadow-sm p-4">
            <div className="text-xs text-slate-500">คาบที่ยังเช็คไม่ครบ</div>
            <div className="text-2xl font-bold text-rose-600 mt-1">
              {compliance.overall.missed_slots.toLocaleString()} คาบ
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {compliance.mode === 'single_date'
                ? `วัน${compliance.dayOfWeek}ที่ ${formatThaiDate(compliance.selectedDate)}`
                : `คำนวณจาก ${compliance.evaluatedDatesCount} วันเรียนที่มีข้อมูล`}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-amber-200/80 shadow-sm p-4">
            <div className="text-xs text-slate-500">ครูที่เช็คชื่อไม่ครบ</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">
              {compliance.overall.incomplete_teachers} / {compliance.overall.total_scheduled_teachers} คน
            </div>
            <div className="text-xs text-slate-500 mt-0.5">เทียบจากครูที่มีตารางสอน</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
            <div className="text-xs text-slate-500">วันที่เช็คชื่อล่าสุดในชีต</div>
            <div className="text-xl font-bold text-slate-900 mt-1">
              {formatThaiDate(data.overall.latest_date)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {data.overall.last_synced_at
                ? `ซิงค์ล่าสุด ${new Date(data.overall.last_synced_at).toLocaleTimeString('th-TH')}`
                : 'ยังไม่ได้ซิงค์'}
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row gap-3">
        {!isTeacher && (
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาชื่อครู หรือ ชื่อวิชา..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="">ทุกวันเรียนที่มีข้อมูล</option>
            {data?.availableDates.map((d) => (
              <option key={d.check_date} value={d.check_date}>
                {formatThaiDate(d.check_date)} ({d.cnt} คาบ)
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            title="เลือกวันที่เฉพาะเพื่อตรวจรายวัน"
          />

          {!isTeacher && (
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="ALL">ทุกห้องเรียน</option>
              {data?.byRoom.map((r) => (
                <option key={r.room_name} value={r.room_name}>
                  ห้อง {r.room_name}
                </option>
              ))}
            </select>
          )}

          {(dateFilter || roomFilter !== 'ALL' || searchText) && (
            <button
              onClick={() => {
                setDateFilter('');
                setRoomFilter('ALL');
                setSearchText('');
              }}
              className="px-3 py-2 rounded-xl text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 cursor-pointer"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setSubTab('compliance')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer transition ${
            subTab === 'compliance'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          {isTeacher ? 'คาบที่ยังขาดเช็คของฉัน' : 'ตรวจเช็คไม่ครบ (เทียบตารางสอน)'}
        </button>
        {!isTeacher && (
          <>
            <button
              onClick={() => setSubTab('teachers')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer transition ${
                subTab === 'teachers'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              สรุปการเช็คชื่อจริง ({data?.byTeacher.length ?? 0})
            </button>
            <button
              onClick={() => setSubTab('rooms')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer transition ${
                subTab === 'rooms'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <School className="w-4 h-4" />
              รายห้องเรียน ({data?.byRoom.length ?? 0})
            </button>
          </>
        )}
        <button
          onClick={() => setSubTab('logs')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer transition ${
            subTab === 'logs'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ListChecks className="w-4 h-4" />
          {isTeacher ? `ประวัติการเช็คชื่อของฉัน (${data?.logs.length ?? 0})` : `ประวัติเช็คชื่อรายคาบ (${data?.logs.length ?? 0})`}
        </button>
      </div>

      {/* Tab Content */}
      {loading && !data ? (
        <div className="p-10 text-center text-slate-500">กำลังโหลดข้อมูลเช็คชื่อจาก Google Sheets...</div>
      ) : subTab === 'compliance' ? (
        <div className="space-y-5">
          {compliance && compliance.selectedHolidayReason ? (
            <div className="bg-sky-50 border border-sky-200 rounded-2xl p-6 text-center text-sky-900 text-sm">
              <div className="font-bold text-base">
                วันหยุด / งดการเรียนการสอน ({formatThaiDate(compliance.selectedDate)})
              </div>
              <div className="mt-1">เหตุผล: {compliance.selectedHolidayReason} — ระบบไม่นำวันนี้มาคิดเป็นวันขาดเช็คชื่อ</div>
            </div>
          ) : compliance && compliance.mode === 'single_date' && (compliance.dayOfWeek === 'ศุกร์' || compliance.dayOfWeek === 'เสาร์') ? (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center text-amber-800 text-sm">
              วัน{compliance.dayOfWeek}ที่ {formatThaiDate(compliance.selectedDate)} เป็นวันหยุดเรียน (ตารางสอนโรงเรียนอิสลาฮียะห์เรียนวันอาทิตย์–พฤหัสบดี)
            </div>
          ) : (
            <>
              {compliance && compliance.mode === 'single_date' && compliance.selectedDate && user.role === 'admin' && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    หากวันที่ <b>{formatThaiDate(compliance.selectedDate)}</b> เป็นวันหยุดนักขัตฤกษ์ / วันสอบ / วันกิจกรรมโรงเรียน สามารถกดตั้งเป็นวันหยุดเพื่อไม่นับเป็นขาดเช็คได้
                  </span>
                  <button
                    onClick={() => markDateAsHoliday(compliance.selectedDate!)}
                    className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold cursor-pointer shrink-0"
                  >
                    ตั้งวันนี้เป็นวันหยุด / งดเรียน
                  </button>
                </div>
              )}

              {compliance && compliance.skippedLowActivityDates?.length > 0 && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl px-4 py-2.5 text-xs text-amber-900">
                  ระบบข้าม <b>{compliance.skippedLowActivityDates.length} วัน</b> ที่มีการเช็คชื่อรวมทั้งโรงเรียนน้อยกว่า 5 คาบ (อาจเป็นวันหยุด/วันสอบ) โดยอัตโนมัติ:{' '}
                  {compliance.skippedLowActivityDates.map((d) => `${formatThaiDate(d.date)} (${d.count} คาบ)`).join(', ')}
                </div>
              )}
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      สรุปครูที่เช็คชื่อไม่ครบ (เรียงจากขาดมากสุด)
                    </h3>
                    <p className="text-xs text-slate-500">
                      คลิกที่แถวของครูเพื่อดูรายละเอียดว่าขาดเช็คชื่อวันไหน คาบไหน ห้องไหน วิชาอะไร
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyIncomplete}
                      onChange={(e) => setOnlyIncomplete(e.target.checked)}
                      className="rounded"
                    />
                    แสดงเฉพาะครูที่เช็คไม่ครบ
                  </label>
                </div>

                {displayedComplianceTeachers.length === 0 ? (
                  <div className="p-10 text-center text-sm text-emerald-700 font-medium">
                    เยี่ยมมากครับ! ไม่พบครูที่เช็คชื่อไม่ครบตามเงื่อนไขที่เลือก
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {displayedComplianceTeachers.map((t) => {
                      const isExpanded = isTeacher ? true : expandedTeacher === t.teacher_short;
                      const barColor =
                        t.rate >= 90
                          ? 'bg-emerald-500'
                          : t.rate >= 70
                          ? 'bg-amber-500'
                          : 'bg-rose-500';
                      const badgeCls =
                        t.missed === 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : t.rate >= 70
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-700';

                      return (
                        <div key={t.teacher_short}>
                          <button
                            onClick={() =>
                              setExpandedTeacher(isExpanded ? null : t.teacher_short)
                            }
                            className="w-full p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/80 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-900">{t.teacher_short}</span>
                                <span className="text-xs text-slate-500">({t.teacher_full})</span>
                                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${badgeCls}`}>
                                  {t.missed === 0 ? 'เช็คครบ 100%' : `ขาดเช็ค ${t.missed} คาบ`}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 mt-1">
                                เช็คแล้ว <b className="text-slate-800">{t.checked}</b> คาบ จากทั้งหมด{' '}
                                <b className="text-slate-800">{t.expected}</b> คาบตามตารางสอน
                              </div>
                            </div>

                            <div className="flex items-center gap-4 shrink-0">
                              <div className="w-36">
                                <div className="flex justify-between text-xs mb-1">
                                  <span className="text-slate-500">ความครบถ้วน</span>
                                  <span className="font-bold text-slate-800">{t.rate}%</span>
                                </div>
                                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${barColor}`}
                                    style={{ width: `${t.rate}%` }}
                                  />
                                </div>
                              </div>
                              {t.missed > 0 && (
                                <span className="text-xs text-indigo-600 font-medium inline-flex items-center gap-0.5">
                                  ดูคาบที่ขาด
                                  {isExpanded ? (
                                    <ChevronUp className="w-4 h-4" />
                                  ) : (
                                    <ChevronDown className="w-4 h-4" />
                                  )}
                                </span>
                              )}
                            </div>
                          </button>

                          {isExpanded && t.missed_details.length > 0 && (
                            <div className="bg-rose-50/40 px-5 py-3 border-t border-rose-100">
                              <div className="text-xs font-semibold text-rose-800 mb-2">
                                รายการคาบที่ยังไม่ได้เช็คชื่อ ({t.missed_details.length} รายการล่าสุด):
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                {t.missed_details.map((m, idx) => (
                                  <div
                                    key={`${m.date}-${m.room_name}-${m.period}-${idx}`}
                                    className="bg-white rounded-xl border border-rose-200/80 px-3 py-2 text-xs"
                                  >
                                    <div className="font-semibold text-slate-900">
                                      ห้อง {m.room_name} • คาบที่ {m.period} • {m.subject}
                                    </div>
                                    <div className="text-slate-500 mt-0.5">
                                      วัน{m.day_of_week}ที่ {formatThaiDate(m.date)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      ) : subTab === 'teachers' ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
          {!data || data.byTeacher.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              ไม่พบข้อมูลการเช็คชื่อตามเงื่อนไขที่เลือก
            </div>
          ) : (
            <table className="w-full text-sm min-w-[740px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="text-left p-3.5 font-semibold">ชื่อครูผู้สอน (ตามที่บันทึกในฟอร์ม)</th>
                  <th className="text-center p-3.5 font-semibold">เช็คชื่อแล้ว (ครั้ง)</th>
                  <th className="text-center p-3.5 font-semibold">จำนวนวัน</th>
                  <th className="text-left p-3.5 font-semibold">ห้องเรียนที่เช็ค</th>
                  <th className="text-left p-3.5 font-semibold">วิชาที่สอน</th>
                  <th className="text-left p-3.5 font-semibold">เช็คล่าสุดเมื่อ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.byTeacher.map((t) => (
                  <tr key={t.teacher_name} className="hover:bg-slate-50/70">
                    <td className="p-3.5 font-semibold text-slate-900">
                      <button
                        onClick={() => {
                          setSearchText(t.teacher_name);
                          setSubTab('logs');
                        }}
                        className="text-left hover:text-indigo-600 hover:underline cursor-pointer"
                      >
                        {t.teacher_name}
                      </button>
                    </td>
                    <td className="p-3.5 text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.check_count} ครั้ง
                      </span>
                    </td>
                    <td className="p-3.5 text-center text-slate-700">{t.days_count} วัน</td>
                    <td className="p-3.5 text-xs text-slate-600 max-w-[200px] truncate" title={t.rooms_list}>
                      {t.rooms_list}
                    </td>
                    <td className="p-3.5 text-xs text-slate-600 max-w-[220px] truncate" title={t.subjects_list}>
                      {t.subjects_list}
                    </td>
                    <td className="p-3.5 text-xs text-slate-600 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{formatThaiDate(t.last_date)}</div>
                      <div className="text-[11px] text-slate-400">{t.last_timestamp}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : subTab === 'rooms' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {data?.byRoom.map((r) => {
            const hasChecks = r.check_count > 0;
            return (
              <div
                key={r.id}
                className={`bg-white rounded-2xl border p-4 shadow-sm flex flex-col justify-between gap-3 ${
                  hasChecks ? 'border-emerald-200' : 'border-rose-200 bg-rose-50/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold text-slate-900">ห้อง {r.room_name}</span>
                    {hasChecks ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" />
                        เช็คแล้ว
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                        <AlertCircle className="w-3 h-3" />
                        ยังไม่พบการเช็ค
                      </span>
                    )}
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <div>
                      จำนวนครั้ง: <b className="text-slate-900">{r.check_count}</b> คาบ • ครู{' '}
                      <b className="text-slate-900">{r.teachers_count}</b> คน
                    </div>
                    <div className="flex items-center gap-1 text-slate-500">
                      <Calendar className="w-3 h-3" />
                      ล่าสุด: {formatThaiDate(r.last_date)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setRoomFilter(r.room_name);
                      setSubTab('logs');
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                  >
                    ดูประวัติห้องนี้
                  </button>
                  <div className="flex items-center gap-1">
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${r.sheet_id}/edit`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline"
                    >
                      เปิดชีต <ExternalLink className="w-3 h-3" />
                    </a>
                    {user.role === 'admin' && (
                      <button
                        onClick={() => handleDeleteSheet(r.id, r.room_name)}
                        className="p-1 text-slate-300 hover:text-rose-600 cursor-pointer"
                        title="ลบชีตห้องนี้"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
          {!data || data.logs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">ไม่พบประวัติการเช็คชื่อ</div>
          ) : (
            <table className="w-full text-sm min-w-[780px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="text-left p-3 font-semibold">วันที่ / เวลาประทับ</th>
                  <th className="text-center p-3 font-semibold">ห้อง</th>
                  <th className="text-center p-3 font-semibold">คาบที่</th>
                  <th className="text-left p-3 font-semibold">วิชา</th>
                  <th className="text-left p-3 font-semibold">ครูผู้สอน</th>
                  <th className="text-center p-3 font-semibold">มา / ขาด / ป่วย / ลา</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.logs.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800">
                        {formatThaiDate(row.check_date)} {row.day_of_week ? `(${row.day_of_week})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">{row.timestamp_raw}</div>
                    </td>
                    <td className="p-3 text-center font-semibold text-indigo-700">{row.room_name}</td>
                    <td className="p-3 text-center text-slate-700">{row.period || '-'}</td>
                    <td className="p-3 text-slate-800">{row.subject || '-'}</td>
                    <td className="p-3 font-medium text-slate-900">{row.teacher_name}</td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <span className="text-emerald-700 font-semibold">มา {row.present_count}</span>
                      {' • '}
                      <span className="text-rose-600 font-semibold">ขาด {row.absent_count}</span>
                      {' • '}
                      <span className="text-amber-700">ป่วย {row.sick_count}</span>
                      {' • '}
                      <span className="text-sky-700">ลา {row.leave_count}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Admin: Holiday management + Add additional classroom sheet */}
      {user.role === 'admin' && (
        <div className="space-y-3">
          <details className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 text-sm">
            <summary className="font-semibold text-slate-700 cursor-pointer">
              จัดการวันหยุดพิเศษ / วันงดการเรียนการสอน ({compliance?.holidays?.length ?? 0} วัน)
            </summary>
            <form onSubmit={handleAddHoliday} className="mt-3 flex flex-col sm:flex-row gap-2.5">
              <input
                type="date"
                required
                value={holidayDate}
                onChange={(e) => setHolidayDate(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                value={holidayReason}
                onChange={(e) => setHolidayReason(e.target.value)}
                placeholder="เหตุผล เช่น วันรัฐธรรมนูญ, วันสอบกลางภาค, วันกีฬาสี"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มวันหยุด
              </button>
            </form>
            {compliance && compliance.holidays?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {compliance.holidays.map((h) => (
                  <span
                    key={h.id}
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900"
                  >
                    <b>{formatThaiDate(h.holiday_date)}</b>: {h.reason}
                    <button
                      onClick={() => handleDeleteHoliday(h.id)}
                      className="text-amber-700 hover:text-rose-600 cursor-pointer"
                      title="ลบวันหยุดนี้"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </details>

          <details className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 text-sm">
            <summary className="font-semibold text-slate-700 cursor-pointer">
              + เพิ่มลิงก์ Google Sheet เช็คชื่อห้องเรียนเพิ่มเติม (เช่น เทอมใหม่ หรือห้องใหม่)
            </summary>
            <form onSubmit={handleAddSheet} className="mt-3 flex flex-col sm:flex-row gap-2.5">
              <input
                required
                value={newRoom}
                onChange={(e) => setNewRoom(e.target.value)}
                placeholder="ชื่อห้อง เช่น 5/2 หรือ 6/2"
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm sm:w-48"
              />
              <input
                required
                value={newSheetUrl}
                onChange={(e) => setNewSheetUrl(e.target.value)}
                placeholder="วางลิงก์ Google Sheet ของห้องนั้น (https://docs.google.com/spreadsheets/d/...)"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มและดึงข้อมูล
              </button>
            </form>
          </details>
        </div>
      )}
    </div>
  );
}
