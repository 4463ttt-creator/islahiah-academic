import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  ClipboardList,
  ExternalLink,
  Megaphone,
  ArrowRight,
  Check,
  RotateCcw,
} from 'lucide-react';
import { api } from '../api';
import {
  formatThaiDate,
  STATUS_META,
  type AcademicTask,
  type Announcement,
  type SubmissionStatus,
  type User,
} from '../types';

interface AdminDashboardData {
  role: 'admin';
  totals: {
    total_tasks: number;
    total_teachers: number;
    total_submissions: number;
    approved_count: number;
    waiting_review_count: number;
    revision_count: number;
    pending_count: number;
  };
  byGroup: Array<{
    subject_group: string;
    total: number;
    approved: number;
    submitted: number;
    remaining: number;
  }>;
  reviewQueue: Array<{
    id: number;
    task_id: number;
    teacher_id: number;
    status: SubmissionStatus;
    submission_url: string;
    teacher_note: string;
    submitted_at: string;
    task_title: string;
    category: string;
    due_date: string;
    teacher_name: string;
    subject_group: string;
  }>;
  upcomingTasks: AcademicTask[];
  announcements: Announcement[];
}

interface TeacherDashboardData {
  role: 'teacher';
  totals: {
    total_assigned: number;
    approved_count: number;
    submitted_count: number;
    revision_count: number;
    pending_count: number;
  };
  myTasks: AcademicTask[];
  announcements: Announcement[];
}

interface Props {
  user: User;
  onNavigate: (tab: string) => void;
}

export default function DashboardView({ user, onNavigate }: Props) {
  const [data, setData] = useState<AdminDashboardData | TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get<AdminDashboardData | TeacherDashboardData>('/api/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function quickReview(subId: number, status: 'approved' | 'revision') {
    let feedback = '';
    if (status === 'revision') {
      const input = window.prompt('ระบุข้อเสนอแนะที่ต้องการให้ครูแก้ไข:');
      if (input === null) return;
      feedback = input;
    } else {
      feedback = 'ตรวจเรียบร้อย อนุมัติแล้ว';
    }
    setBusyId(subId);
    try {
      await api.put(`/api/tasks/submissions/${subId}/review`, {
        status,
        admin_feedback: feedback,
      });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  if (loading || !data) {
    return (
      <div className="p-8 text-center text-slate-500">กำลังโหลดข้อมูลภาพรวม...</div>
    );
  }

  if (data.role === 'admin') {
    const pct =
      data.totals.total_submissions > 0
        ? Math.round((data.totals.approved_count / data.totals.total_submissions) * 100)
        : 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">แดชบอร์ดภาพรวมงานวิชาการ</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              ยินดีต้อนรับ {user.full_name} • ติดตามความคืบหน้าครูทั้งโรงเรียนในที่เดียว
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onNavigate('matrix')}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
            >
              ดูตารางเช็กส่งงาน
            </button>
            <button
              onClick={() => onNavigate('tasks')}
              className="px-4 py-2 text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
            >
              + สั่งงานวิชาการใหม่
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="ตรวจผ่านแล้วทั้งหมด"
            value={`${pct}%`}
            sub={`${data.totals.approved_count} / ${data.totals.total_submissions} รายการ`}
            icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
            accent="bg-emerald-50"
          />
          <StatCard
            title="ส่งแล้ว รอตรวจ"
            value={String(data.totals.waiting_review_count)}
            sub="รายการที่ครูส่งเข้ามาใหม่"
            icon={<Clock className="w-5 h-5 text-amber-600" />}
            accent="bg-amber-50"
          />
          <StatCard
            title="ยังไม่ส่ง / กำลังทำ"
            value={String(data.totals.pending_count + data.totals.revision_count)}
            sub={`ขอแก้ไข ${data.totals.revision_count} รายการ`}
            icon={<AlertCircle className="w-5 h-5 text-rose-600" />}
            accent="bg-rose-50"
          />
          <StatCard
            title="รายการงาน / ครูในระบบ"
            value={`${data.totals.total_tasks} งาน`}
            sub={`ครูผู้สอนที่ใช้งาน ${data.totals.total_teachers} คน`}
            icon={<ClipboardList className="w-5 h-5 text-indigo-600" />}
            accent="bg-indigo-50"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Pending Review Queue */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900">คิวงานที่ครูส่งแล้ว (รอแอดมินตรวจ)</h3>
                <p className="text-xs text-slate-500">กดอนุมัติหรือส่งกลับให้แก้ไขได้ทันที</p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                {data.reviewQueue.length} รายการ
              </span>
            </div>
            {data.reviewQueue.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                ไม่มีงานค้างตรวจในขณะนี้ เยี่ยมมากครับ!
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.reviewQueue.map((item) => (
                  <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-slate-900 text-sm">{item.teacher_name}</span>
                        <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {item.subject_group}
                        </span>
                      </div>
                      <p className="text-sm text-indigo-700 font-medium mt-0.5 truncate">{item.task_title}</p>
                      {item.teacher_note && (
                        <p className="text-xs text-slate-500 mt-0.5">หมายเหตุ: {item.teacher_note}</p>
                      )}
                      {item.submission_url && (
                        <a
                          href={item.submission_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline mt-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          เปิดดูไฟล์งานที่แนบ
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        disabled={busyId === item.id}
                        onClick={() => quickReview(item.id, 'approved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        อนุมัติ
                      </button>
                      <button
                        disabled={busyId === item.id}
                        onClick={() => quickReview(item.id, 'revision')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        ขอแก้ไข
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Progress by Subject Group */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-semibold text-slate-900">ความคืบหน้าแยกตามกลุ่มสาระฯ</h3>
              <p className="text-xs text-slate-500">คิดจากงานที่ตรวจผ่านแล้ว</p>
            </div>
            <div className="p-5 space-y-4">
              {data.byGroup.map((g) => {
                const ratio = g.total > 0 ? Math.round((g.approved / g.total) * 100) : 0;
                return (
                  <div key={g.subject_group}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700">{g.subject_group}</span>
                      <span className="text-slate-500">
                        {g.approved}/{g.total} ({ratio}%)
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-teal-500 rounded-full transition-all"
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Upcoming Deadlines + Announcements */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-slate-900">กำหนดส่งงานที่ใกล้ถึง</h3>
              <button
                onClick={() => onNavigate('calendar')}
                className="text-xs text-indigo-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                ดูปฏิทิน <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-2.5">
              {data.upcomingTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{t.title}</p>
                    <p className="text-xs text-slate-500">
                      {t.category} • กำหนดส่ง {formatThaiDate(t.due_date)}
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 shrink-0">
                    ผ่าน {t.approved_count ?? 0}/{t.total_assigned ?? 0}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-indigo-600" />
                ประกาศงานวิชาการล่าสุด
              </h3>
              <button
                onClick={() => onNavigate('announcements')}
                className="text-xs text-indigo-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                ทั้งหมด <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-3">
              {data.announcements.map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100">
                  <p className="text-sm font-semibold text-slate-900">{a.title}</p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{a.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Teacher Dashboard
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">สวัสดีครับ {user.full_name}</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            กลุ่มสาระการเรียนรู้{user.subject_group} • {user.position}
          </p>
        </div>
        <button
          onClick={() => onNavigate('tasks')}
          className="px-4 py-2 text-sm font-medium rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
        >
          ไปหน้าส่งงานวิชาการของฉัน
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="งานที่ได้รับมอบหมาย"
          value={String(data.totals.total_assigned || 0)}
          sub="รายการทั้งหมด"
          icon={<ClipboardList className="w-5 h-5 text-indigo-600" />}
          accent="bg-indigo-50"
        />
        <StatCard
          title="ตรวจผ่านแล้ว"
          value={String(data.totals.approved_count || 0)}
          sub="เรียบร้อยแล้ว"
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
          accent="bg-emerald-50"
        />
        <StatCard
          title="ส่งแล้ว รอตรวจ"
          value={String(data.totals.submitted_count || 0)}
          sub="อยู่ระหว่างฝ่ายวิชาการตรวจ"
          icon={<Clock className="w-5 h-5 text-amber-600" />}
          accent="bg-amber-50"
        />
        <StatCard
          title="ต้องส่ง / ขอแก้ไข"
          value={String((data.totals.pending_count || 0) + (data.totals.revision_count || 0))}
          sub={`ขอแก้ไข ${data.totals.revision_count || 0} รายการ`}
          icon={<AlertCircle className="w-5 h-5 text-rose-600" />}
          accent="bg-rose-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">รายการงานวิชาการของฉัน</h3>
            <button
              onClick={() => onNavigate('tasks')}
              className="text-xs text-indigo-600 hover:underline cursor-pointer"
            >
              ส่งงาน / อัปเดตสถานะ →
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.myTasks.map((t) => {
              const st = STATUS_META[t.my_status || 'pending'];
              return (
                <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t.category} • กำหนดส่ง {formatThaiDate(t.due_date)}
                    </p>
                    {t.my_admin_feedback && (
                      <p className="text-xs text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg mt-1.5 inline-block">
                        ข้อเสนอแนะวิชาการ: {t.my_admin_feedback}
                      </p>
                    )}
                  </div>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${st.bg} ${st.text}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                    {st.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
          <h3 className="font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <Megaphone className="w-4 h-4 text-indigo-600" />
            ประกาศจากฝ่ายวิชาการ
          </h3>
          <div className="space-y-3">
            {data.announcements.map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100">
                <p className="text-sm font-semibold text-slate-900">{a.title}</p>
                <p className="text-xs text-slate-600 mt-1">{a.content}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  sub,
  icon,
  accent,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-500">{title}</span>
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${accent}`}>{icon}</div>
      </div>
      <div className="text-2xl font-bold text-slate-900">{value}</div>
      <div className="text-xs text-slate-500 mt-0.5">{sub}</div>
    </div>
  );
}
