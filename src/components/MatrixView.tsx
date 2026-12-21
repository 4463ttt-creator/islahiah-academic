import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Search, X } from 'lucide-react';
import { api } from '../api';
import {
  formatThaiDate,
  STATUS_META,
  SUBJECT_GROUPS,
  type Submission,
  type SubmissionStatus,
} from '../types';

interface MatrixData {
  teachers: Array<{
    id: number;
    username: string;
    full_name: string;
    subject_group: string;
    position: string;
  }>;
  tasks: Array<{
    id: number;
    title: string;
    category: string;
    due_date: string;
    target_group: string;
  }>;
  submissions: Submission[];
}

export default function MatrixView() {
  const [data, setData] = useState<MatrixData | null>(null);
  const [loading, setLoading] = useState(true);
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<{
    sub: Submission;
    teacherName: string;
    taskTitle: string;
  } | null>(null);
  const [reviewStatus, setReviewStatus] = useState<SubmissionStatus>('approved');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get<MatrixData>('/api/matrix');
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const subMap = useMemo(() => {
    const map = new Map<string, Submission>();
    if (!data) return map;
    for (const s of data.submissions) {
      map.set(`${s.teacher_id}-${s.task_id}`, s);
    }
    return map;
  }, [data]);

  const filteredTeachers = useMemo(() => {
    if (!data) return [];
    return data.teachers.filter((t) => {
      if (groupFilter !== 'ALL' && t.subject_group !== groupFilter) return false;
      if (query.trim() && !t.full_name.toLowerCase().includes(query.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [data, groupFilter, query]);

  function openReview(sub: Submission, teacherName: string, taskTitle: string) {
    setSelected({ sub, teacherName, taskTitle });
    setReviewStatus(sub.status === 'submitted' ? 'approved' : sub.status);
    setReviewFeedback(sub.admin_feedback || '');
  }

  async function saveReview() {
    if (!selected) return;
    setSaving(true);
    try {
      await api.put(`/api/tasks/submissions/${selected.sub.id}/review`, {
        status: reviewStatus,
        admin_feedback: reviewFeedback,
      });
      setSelected(null);
      await load();
    } finally {
      setSaving(false);
    }
  }

  if (loading || !data) {
    return <div className="p-8 text-center text-slate-500">กำลังโหลดตารางติดตามการส่งงาน...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ตารางเช็กการส่งงานของครูทั้งโรงเรียน</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            คลิกที่ช่องสถานะเพื่อดูไฟล์แนบ อนุมัติ หรือส่งกลับให้ครูแก้ไขได้ทันที
          </p>
        </div>
        <a
          href="/api/export/csv"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm"
        >
          <Download className="w-4 h-4" />
          ส่งออก CSV (เปิดใน Google Sheets / Excel)
        </a>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ค้นหาชื่อครู..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="ALL">ทุกกลุ่มสาระการเรียนรู้</option>
          {SUBJECT_GROUPS.filter((g) => g !== 'ฝ่ายวิชาการ').map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-2 text-xs">
        {(Object.keys(STATUS_META) as SubmissionStatus[]).map((key) => {
          const m = STATUS_META[key];
          return (
            <span
              key={key}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium ${m.bg} ${m.text}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
              {m.label}
            </span>
          );
        })}
      </div>

      {/* Matrix Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[760px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="text-left p-3.5 font-semibold text-slate-700 sticky left-0 bg-slate-50 z-10 min-w-[200px] border-r border-slate-200">
                ครูผู้สอน / กลุ่มสาระฯ
              </th>
              {data.tasks.map((task) => (
                <th
                  key={task.id}
                  className="text-left p-3 font-semibold text-slate-700 min-w-[165px] border-r border-slate-100 last:border-r-0"
                >
                  <div className="line-clamp-2 text-xs leading-snug">{task.title}</div>
                  <div className="text-[11px] font-normal text-slate-500 mt-1">
                    ส่ง {formatThaiDate(task.due_date)}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredTeachers.map((teacher) => (
              <tr key={teacher.id} className="hover:bg-slate-50/50">
                <td className="p-3.5 sticky left-0 bg-white z-10 border-r border-slate-200">
                  <div className="font-medium text-slate-900">{teacher.full_name}</div>
                  <div className="text-xs text-slate-500">{teacher.subject_group}</div>
                </td>
                {data.tasks.map((task) => {
                  const sub = subMap.get(`${teacher.id}-${task.id}`);
                  if (!sub) {
                    return (
                      <td key={task.id} className="p-3 text-center text-xs text-slate-300 border-r border-slate-100 last:border-r-0">
                        —
                      </td>
                    );
                  }
                  const m = STATUS_META[sub.status];
                  return (
                    <td key={task.id} className="p-2.5 border-r border-slate-100 last:border-r-0">
                      <button
                        onClick={() => openReview(sub, teacher.full_name, task.title)}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold transition hover:ring-2 hover:ring-indigo-400 cursor-pointer ${m.bg} ${m.text}`}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.dot}`} />
                          <span className="truncate">{m.label}</span>
                        </div>
                        {sub.submission_url && (
                          <div className="text-[10px] opacity-80 mt-0.5 truncate">มีลิงก์ไฟล์แนบ</div>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Review Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">ตรวจงาน / อัปเดตสถานะ</h3>
              <button
                onClick={() => setSelected(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm">
              <div className="bg-slate-50 p-3 rounded-xl space-y-1">
                <div className="font-semibold text-slate-900">{selected.teacherName}</div>
                <div className="text-xs text-indigo-700">{selected.taskTitle}</div>
                {selected.sub.teacher_note && (
                  <div className="text-xs text-slate-600 pt-1">
                    หมายเหตุจากครู: {selected.sub.teacher_note}
                  </div>
                )}
                {selected.sub.submission_url ? (
                  <a
                    href={selected.sub.submission_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-teal-700 font-medium hover:underline pt-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    เปิดไฟล์งานที่ครูแนบมา
                  </a>
                ) : (
                  <div className="text-xs text-slate-400 pt-1">ยังไม่ได้แนบลิงก์ไฟล์งาน</div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">เปลี่ยนสถานะเป็น</label>
                <select
                  value={reviewStatus}
                  onChange={(e) => setReviewStatus(e.target.value as SubmissionStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="approved">ตรวจผ่านแล้ว (อนุมัติ)</option>
                  <option value="revision">ขอแก้ไข (ส่งกลับให้ครู)</option>
                  <option value="submitted">ส่งแล้ว (รอตรวจ)</option>
                  <option value="in_progress">กำลังดำเนินการ</option>
                  <option value="pending">ยังไม่ส่ง</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  ข้อเสนอแนะจากฝ่ายวิชาการ
                </label>
                <textarea
                  rows={3}
                  value={reviewFeedback}
                  onChange={(e) => setReviewFeedback(e.target.value)}
                  placeholder="เช่น ตรวจครบถ้วนเรียบร้อย หรือระบุจุดที่ต้องการให้ปรับแก้..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setSelected(null)}
                  className="px-4 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  disabled={saving}
                  onClick={saveReview}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกผลการตรวจ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
