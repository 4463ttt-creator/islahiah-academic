import { Fragment, useEffect, useState } from 'react';
import {
  Users,
  AlertTriangle,
  Download,
  RefreshCw,
  Search,
  CheckCircle2,
  School,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api } from '../api';

interface SubjectBreakdown {
  subject: string;
  present_count: number;
  absent_count: number;
  sick_count: number;
  leave_count: number;
  leave_as_absent: number;
  effective_absent: number;
  periods_per_week: number;
  max_absent: number;
  ms_status: 'ms' | 'warning' | 'normal';
  total_periods: number;
  attendance_rate: number;
}

interface RiskSubject {
  subject: string;
  rate: number;
  effective_absent: number;
  max_absent: number;
  periods_per_week: number;
  total_periods: number;
}

interface WarningSubject {
  subject: string;
  effective_absent: number;
  max_absent: number;
  periods_per_week: number;
}

interface StudentRow {
  id: number;
  room_name: string;
  student_name: string;
  present_count: number;
  absent_count: number;
  sick_count: number;
  leave_count: number;
  leave_as_absent: number;
  effective_absent: number;
  total_periods: number;
  attendance_rate: number;
  risk_subjects: RiskSubject[];
  warning_subjects?: WarningSubject[];
  risk_subject_count: number;
  has_warning_subject: boolean;
  subjects: SubjectBreakdown[];
}

interface RoomStat {
  room_name: string;
  student_count: number;
  below80_count: number;
  avg_rate: number | null;
  max_periods: number;
}

interface StudentAttendanceData {
  hasSubjectData: boolean;
  overall: {
    total_students: number;
    below80_count: number;
    warning_count: number;
    avg_rate: number;
    total_present: number;
    total_absent: number;
    total_sick: number;
    total_leave: number;
    last_synced_at: string | null;
  };
  byRoom: RoomStat[];
  subjects: string[];
  students: StudentRow[];
}

export default function StudentAttendanceView() {
  const [data, setData] = useState<StudentAttendanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [riskFilter, setRiskFilter] = useState<'all' | 'below80' | 'warning'>('all');
  const [search, setSearch] = useState('');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  async function load(autoSyncIfNeeded = false) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (roomFilter !== 'ALL') qs.set('room', roomFilter);
      if (subjectFilter !== 'ALL') qs.set('subject', subjectFilter);
      if (riskFilter !== 'all') qs.set('risk', riskFilter);
      if (search.trim()) qs.set('search', search.trim());

      const res = await api.get<StudentAttendanceData>(`/api/attendance/students?${qs.toString()}`);
      setData(res);

      if (autoSyncIfNeeded && (!res.hasSubjectData || res.overall.total_students === 0)) {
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
  }, [roomFilter, subjectFilter, riskFilter, search]);

  async function handleSync() {
    setSyncing(true);
    try {
      await api.post('/api/attendance/sync');
      await load(false);
    } finally {
      setSyncing(false);
    }
  }

  const exportUrl = `/api/attendance/students/export-csv?room=${encodeURIComponent(
    roomFilter
  )}&subject=${encodeURIComponent(subjectFilter)}&risk=${encodeURIComponent(riskFilter)}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-teal-600" />
            สรุปการมาเรียนนักเรียน (เช็ก มส. แยกรายวิชา)
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            เกณฑ์: <b>ลา 4 = ขาด 1</b> • <b>มส. แยกรายวิชา</b> (1 คาบ/สัปดาห์ ขาดได้ไม่เกิน 4 • 2 คาบ ไม่เกิน 8 • 3 คาบ ไม่เกิน 12)
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={exportUrl}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            <Download className="w-4 h-4 text-teal-600" />
            ส่งออก CSV รายวิชา
          </a>
          <button
            disabled={syncing}
            onClick={handleSync}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'กำลังอัปเดต...' : 'อัปเดตข้อมูลล่าสุด'}
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
            <div className="text-xs text-slate-500">จำนวนนักเรียนทั้งหมด</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {data.overall.total_students.toLocaleString()} คน
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {roomFilter === 'ALL' ? `จาก ${data.byRoom.length} ห้องเรียน` : `เฉพาะห้อง ${roomFilter}`}
              {subjectFilter !== 'ALL' ? ` • ${subjectFilter}` : ''}
            </div>
          </div>

          <button
            onClick={() => setRiskFilter(riskFilter === 'below80' ? 'all' : 'below80')}
            className={`text-left bg-white rounded-2xl border shadow-sm p-4 transition cursor-pointer ${
              riskFilter === 'below80'
                ? 'border-rose-500 ring-2 ring-rose-200'
                : 'border-rose-200/80 hover:border-rose-300'
            }`}
          >
            <div className="text-xs text-rose-600 font-semibold flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              นักเรียนติด มส. (ขาดเกินเกณฑ์)
            </div>
            <div className="text-2xl font-bold text-rose-600 mt-1">
              {data.overall.below80_count.toLocaleString()} คน
            </div>
            <div className="text-xs text-slate-500 mt-0.5">คลิกเพื่อกรองเฉพาะนักเรียนติด มส.</div>
          </button>

          <button
            onClick={() => setRiskFilter(riskFilter === 'warning' ? 'all' : 'warning')}
            className={`text-left bg-white rounded-2xl border shadow-sm p-4 transition cursor-pointer ${
              riskFilter === 'warning'
                ? 'border-amber-500 ring-2 ring-amber-200'
                : 'border-amber-200/80 hover:border-amber-300'
            }`}
          >
            <div className="text-xs text-amber-700 font-semibold">ใกล้ มส. (เฝ้าระวัง)</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">
              {data.overall.warning_count} คน
            </div>
            <div className="text-xs text-slate-500 mt-0.5">ขาดถึง 75–100% ของเพดาน</div>
          </button>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
            <div className="text-xs text-slate-500">ยอดการบันทึกทั้งหมด</div>
            <div className="text-xs space-y-0.5 mt-1.5">
              <div className="flex justify-between">
                <span className="text-emerald-700 font-medium">มาเรียน</span>
                <b>{data.overall.total_present.toLocaleString()} คาบ</b>
              </div>
              <div className="flex justify-between">
                <span className="text-rose-600 font-medium">ขาดเรียน</span>
                <b>{data.overall.total_absent.toLocaleString()} คาบ</b>
              </div>
              <div className="flex justify-between">
                <span className="text-amber-700">ลาป่วย / ลากิจ</span>
                <b>
                  {data.overall.total_sick.toLocaleString()} / {data.overall.total_leave.toLocaleString()}
                </b>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Room Chips Summary */}
      {data && data.byRoom.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
          <div className="text-xs font-semibold text-slate-600 mb-2.5 flex items-center gap-1.5">
            <School className="w-4 h-4 text-indigo-500" />
            เลือกดูรายห้องเรียน (ตัวเลขสีแดง = จำนวนนักเรียนที่มีอย่างน้อย 1 วิชาต่ำกว่า 80%)
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setRoomFilter('ALL');
                setSubjectFilter('ALL');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
                roomFilter === 'ALL'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              ทุกห้อง ({data.byRoom.length})
            </button>
            {data.byRoom.map((r) => (
              <button
                key={r.room_name}
                onClick={() => {
                  setRoomFilter(r.room_name);
                  setSubjectFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition inline-flex items-center gap-1.5 ${
                  roomFilter === r.room_name
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <span>ห้อง {r.room_name}</span>
                {r.below80_count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      roomFilter === r.room_name
                        ? 'bg-white text-rose-600'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    มส. {r.below80_count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search, Subject & Risk Filter */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ-สกุลนักเรียน..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white max-w-[240px]"
          >
            <option value="ALL">ทุกรายวิชา (สรุป + กางดูรายวิชา)</option>
            {data?.subjects.map((sub) => (
              <option key={sub} value={sub}>
                เฉพาะวิชา: {sub}
              </option>
            ))}
          </select>

          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as 'all' | 'below80' | 'warning')}
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">นักเรียนทั้งหมด</option>
            <option value="below80">ติด มส. (ขาดเกินเกณฑ์รายวิชา)</option>
            <option value="warning">ใกล้ มส. (เฝ้าระวัง)</option>
          </select>
        </div>
      </div>

      {/* Students Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
        {loading && !data ? (
          <div className="p-10 text-center text-slate-500">กำลังโหลดข้อมูลนักเรียนแยกรายวิชา...</div>
        ) : !data || data.students.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            ไม่พบข้อมูลนักเรียนตามเงื่อนไขที่เลือก
          </div>
        ) : (
          <table className="w-full text-sm min-w-[880px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="text-center p-3.5 font-semibold w-14">ห้อง</th>
                <th className="text-left p-3.5 font-semibold">ชื่อ-นามสกุลนักเรียน (คลิกดูรายวิชา)</th>
                <th className="text-center p-3.5 font-semibold text-emerald-700">มา</th>
                <th className="text-center p-3.5 font-semibold text-rose-600">ขาดจริง</th>
                <th className="text-center p-3.5 font-semibold text-amber-700">ลาป่วย/ลากิจ</th>
                <th className="text-center p-3.5 font-semibold text-rose-700">ขาดสุทธิ</th>
                <th className="text-center p-3.5 font-semibold">รวม</th>
                <th className="text-left p-3.5 font-semibold">สถานะ มส. (แยกรายวิชา)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.students.map((s) => {
                const rowKey = `${s.room_name}-${s.student_name}`;
                const isExpanded = expandedKey === rowKey;
                const isRisk = s.risk_subject_count > 0;

                return (
                  <Fragment key={rowKey}>
                    <tr
                      onClick={() => setExpandedKey(isExpanded ? null : rowKey)}
                      className={`cursor-pointer transition ${
                        isRisk ? 'bg-rose-50/40 hover:bg-rose-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="p-3 text-center font-semibold text-indigo-700">{s.room_name}</td>
                      <td className="p-3">
                        <div className="font-medium text-slate-900 flex items-center gap-1.5">
                          <span>{s.student_name}</span>
                          {s.subjects.length > 0 &&
                            (isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-slate-400" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-slate-400" />
                            ))}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          เวลาเรียนเฉลี่ย {s.total_periods > 0 ? `${s.attendance_rate}%` : '-'} ({s.subjects.length} วิชา)
                        </div>
                      </td>
                      <td className="p-3 text-center text-emerald-700 font-semibold">{s.present_count}</td>
                      <td className="p-3 text-center text-rose-600 font-semibold">{s.absent_count}</td>
                      <td className="p-3 text-center text-xs text-slate-600">
                        <span className="text-amber-700">{s.sick_count}</span> /{' '}
                        <span className="text-sky-700">{s.leave_count}</span>
                      </td>
                      <td className="p-3 text-center">
                        <span className="font-bold text-rose-700">{s.effective_absent}</span>
                        {s.leave_as_absent > 0 && (
                          <div className="text-[10px] text-amber-700">(ลา +{s.leave_as_absent})</div>
                        )}
                      </td>
                      <td className="p-3 text-center text-slate-600">{s.total_periods}</td>
                      <td className="p-3">
                        {s.total_periods === 0 ? (
                          <span className="text-xs text-slate-400">ยังไม่มีข้อมูล</span>
                        ) : isRisk ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700">
                              <AlertTriangle className="w-3 h-3" />
                              มส. {s.risk_subject_count} วิชา
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {s.risk_subjects.map((rs) => (
                                <span
                                  key={rs.subject}
                                  className="text-[11px] px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 font-medium"
                                >
                                  {rs.subject} ({rs.effective_absent}/{rs.max_absent} คาบ)
                                </span>
                              ))}
                            </div>
                          </div>
                        ) : s.has_warning_subject ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                              ใกล้ มส. ({s.warning_subjects?.length ?? 1} วิชา)
                            </span>
                            {s.warning_subjects && s.warning_subjects.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {s.warning_subjects.map((ws) => (
                                  <span
                                    key={ws.subject}
                                    className="text-[11px] px-2 py-0.5 rounded-md bg-white border border-amber-200 text-amber-800"
                                  >
                                    {ws.subject} ({ws.effective_absent}/{ws.max_absent})
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" />
                            ปกติทุกวิชา
                          </span>
                        )}
                      </td>
                    </tr>

                    {isExpanded && s.subjects.length > 0 && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={8} className="p-4">
                          <div className="text-xs font-bold text-slate-700 mb-2">
                            รายละเอียดเวลาเรียนแยกรายวิชาของ {s.student_name} (ห้อง {s.room_name})
                          </div>
                          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                  <th className="text-left p-2.5 font-semibold">รายวิชา</th>
                                  <th className="text-center p-2.5 font-semibold">คาบ/สัปดาห์</th>
                                  <th className="text-center p-2.5 font-semibold text-emerald-700">มา</th>
                                  <th className="text-center p-2.5 font-semibold text-rose-600">ขาดจริง</th>
                                  <th className="text-center p-2.5 font-semibold text-amber-700">ลาป่วย/ลากิจ</th>
                                  <th className="text-center p-2.5 font-semibold text-rose-700">ขาดสุทธิ / เกณฑ์สูงสุด</th>
                                  <th className="text-center p-2.5 font-semibold">เช็คแล้ว</th>
                                  <th className="text-center p-2.5 font-semibold">ผล มส.</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {s.subjects.map((sub) => {
                                  const isMs = sub.ms_status === 'ms';
                                  const isWarn = sub.ms_status === 'warning';
                                  return (
                                    <tr key={sub.subject} className={isMs ? 'bg-rose-50/70' : isWarn ? 'bg-amber-50/40' : ''}>
                                      <td className="p-2.5 font-medium text-slate-900">{sub.subject}</td>
                                      <td className="p-2.5 text-center text-slate-600">{sub.periods_per_week} คาบ</td>
                                      <td className="p-2.5 text-center text-emerald-700 font-semibold">
                                        {sub.present_count}
                                      </td>
                                      <td className="p-2.5 text-center text-rose-600 font-semibold">
                                        {sub.absent_count}
                                      </td>
                                      <td className="p-2.5 text-center text-slate-600">
                                        {sub.sick_count} / {sub.leave_count}
                                      </td>
                                      <td className="p-2.5 text-center font-bold">
                                        <span className={isMs ? 'text-rose-700' : isWarn ? 'text-amber-700' : 'text-slate-800'}>
                                          {sub.effective_absent}
                                        </span>
                                        <span className="text-slate-400 font-normal"> / {sub.max_absent}</span>
                                      </td>
                                      <td className="p-2.5 text-center text-slate-600">{sub.total_periods} คาบ</td>
                                      <td className="p-2.5 text-center">
                                        {isMs ? (
                                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                                            มส.
                                          </span>
                                        ) : isWarn ? (
                                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                                            ใกล้ มส.
                                          </span>
                                        ) : (
                                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">
                                            ปกติ
                                          </span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
