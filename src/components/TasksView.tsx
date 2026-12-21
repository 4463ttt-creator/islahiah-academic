import { useEffect, useState, type FormEvent } from 'react';
import {
  Plus,
  ExternalLink,
  Trash2,
  Eye,
  Send,
  X,
  Calendar,
  FolderOpen,
  Check,
  RotateCcw,
} from 'lucide-react';
import { api } from '../api';
import {
  formatThaiDate,
  PRIORITY_META,
  STATUS_META,
  SUBJECT_GROUPS,
  TASK_CATEGORIES,
  type AcademicTask,
  type Submission,
  type SubmissionStatus,
  type TaskPriority,
  type User,
} from '../types';

interface Props {
  user: User;
}

export default function TasksView({ user }: Props) {
  const [tasks, setTasks] = useState<AcademicTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  // Admin: Create task modal
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: TASK_CATEGORIES[0],
    academic_term: '2/2569',
    due_date: '2026-12-30',
    priority: 'normal' as TaskPriority,
    target_group: 'ALL',
    reference_url: '',
  });
  const [saving, setSaving] = useState(false);

  // Admin: Inspect task submissions modal
  const [inspectTask, setInspectTask] = useState<AcademicTask | null>(null);
  const [inspectSubs, setInspectSubs] = useState<Submission[]>([]);

  // Teacher: Submit work modal
  const [submitTask, setSubmitTask] = useState<AcademicTask | null>(null);
  const [submitForm, setSubmitForm] = useState({
    status: 'submitted' as SubmissionStatus,
    submission_url: '',
    teacher_note: '',
  });

  async function loadTasks() {
    setLoading(true);
    try {
      const res = await api.get<{ tasks: AcademicTask[] }>('/api/tasks');
      setTasks(res.tasks);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTasks();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/api/tasks', form);
      setShowCreate(false);
      setForm({
        title: '',
        description: '',
        category: TASK_CATEGORIES[0],
        academic_term: '2/2569',
        due_date: '2026-12-30',
        priority: 'normal',
        target_group: 'ALL',
        reference_url: '',
      });
      await loadTasks();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(taskId: number) {
    if (!window.confirm('ยืนยันการลบรายการงานวิชาการนี้? ข้อมูลการส่งงานของครูในรายการนี้จะถูกลบด้วย')) {
      return;
    }
    await api.del(`/api/tasks/${taskId}`);
    await loadTasks();
  }

  async function openInspect(task: AcademicTask) {
    setInspectTask(task);
    const res = await api.get<{ task: AcademicTask; submissions: Submission[] }>(
      `/api/tasks/${task.id}/submissions`
    );
    setInspectSubs(res.submissions);
  }

  async function reviewSubmission(subId: number, status: 'approved' | 'revision') {
    let feedback = 'ตรวจเรียบร้อย อนุมัติแล้ว';
    if (status === 'revision') {
      const input = window.prompt('ระบุข้อเสนอแนะที่ต้องการให้ครูแก้ไข:');
      if (input === null) return;
      feedback = input;
    }
    await api.put(`/api/tasks/submissions/${subId}/review`, { status, admin_feedback: feedback });
    if (inspectTask) {
      await openInspect(inspectTask);
    }
    await loadTasks();
  }

  function openTeacherSubmit(task: AcademicTask) {
    setSubmitTask(task);
    setSubmitForm({
      status: task.my_status === 'in_progress' ? 'in_progress' : 'submitted',
      submission_url: task.my_submission_url || '',
      teacher_note: task.my_teacher_note || '',
    });
  }

  async function handleTeacherSubmit(e: FormEvent) {
    e.preventDefault();
    if (!submitTask) return;
    setSaving(true);
    try {
      await api.put(`/api/tasks/${submitTask.id}/my-submission`, submitForm);
      setSubmitTask(null);
      await loadTasks();
    } finally {
      setSaving(false);
    }
  }

  const filtered = tasks.filter(
    (t) => categoryFilter === 'ALL' || t.category === categoryFilter
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {user.role === 'admin' ? 'จัดการงานวิชาการทั้งหมด' : 'งานวิชาการของฉัน'}
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            {user.role === 'admin'
              ? 'สร้างรายการงาน กำหนดวันส่ง มอบหมายกลุ่มสาระ และตรวจงานครู'
              : 'ดูรายละเอียดงาน แนบลิงก์ไฟล์ส่งงาน และติดตามผลการตรวจจากฝ่ายวิชาการ'}
          </p>
        </div>
        {user.role === 'admin' && (
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            สร้างงานวิชาการใหม่
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setCategoryFilter('ALL')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition ${
            categoryFilter === 'ALL'
              ? 'bg-indigo-600 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          ทั้งหมด ({tasks.length})
        </button>
        {TASK_CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition ${
              categoryFilter === cat
                ? 'bg-indigo-600 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-500">กำลังโหลดรายการงาน...</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
          ยังไม่มีรายการงานในหมวดหมู่นี้
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((task) => {
            const pr = PRIORITY_META[task.priority] || PRIORITY_META.normal;
            const total = task.total_assigned || 0;
            const approved = task.approved_count || 0;
            const pct = total > 0 ? Math.round((approved / total) * 100) : 0;

            return (
              <div
                key={task.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${pr.cls}`}>
                      {pr.label}
                    </span>
                    <span className="text-xs px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                      {task.category}
                    </span>
                    <span className="text-xs text-slate-500">ภาคเรียน {task.academic_term}</span>
                    <span className="text-xs text-slate-500">
                      • กลุ่มเป้าหมาย: {task.target_group === 'ALL' ? 'ครูทุกคน' : task.target_group}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{task.title}</h3>
                  {task.description && (
                    <p className="text-sm text-slate-600">{task.description}</p>
                  )}

                  <div className="flex items-center gap-4 text-xs text-slate-500 pt-1 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                      กำหนดส่ง: {formatThaiDate(task.due_date)}
                    </span>
                    {task.reference_url && (
                      <a
                        href={task.reference_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-teal-700 hover:underline font-medium"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        แบบฟอร์ม / โฟลเดอร์อ้างอิง
                      </a>
                    )}
                  </div>

                  {user.role === 'teacher' && task.my_admin_feedback && (
                    <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <span className="font-semibold">ข้อเสนอแนะจากวิชาการ:</span> {task.my_admin_feedback}
                    </div>
                  )}
                </div>

                {user.role === 'admin' ? (
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0 lg:min-w-[230px]">
                    <div className="w-full">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-600">
                          ผ่าน {approved}/{total} • รอตรวจ {task.submitted_count ?? 0}
                        </span>
                        <span className="font-semibold text-indigo-700">{pct}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openInspect(task)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        ตรวจรายชื่อครู
                      </button>
                      <button
                        onClick={() => handleDelete(task.id)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="ลบงานนี้"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 shrink-0">
                    {(() => {
                      const st = STATUS_META[task.my_status || 'pending'];
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${st.bg} ${st.text}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                      );
                    })()}
                    <button
                      onClick={() => openTeacherSubmit(task)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {task.my_status === 'approved' ? 'ดูข้อมูลที่ส่ง' : 'ส่งงาน / อัปเดต'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Admin: Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">สร้างรายการงานวิชาการใหม่</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่องานวิชาการ *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="เช่น ส่งแผนการจัดการเรียนรู้ ภาคเรียนที่ 2/2569"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมวดหมู่ *</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {TASK_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ภาคเรียน</label>
                  <input
                    value={form.academic_term}
                    onChange={(e) => setForm({ ...form, academic_term: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันกำหนดส่ง *</label>
                  <input
                    type="date"
                    required
                    value={form.due_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ระดับความสำคัญ</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as TaskPriority })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="high">ด่วน</option>
                    <option value="normal">ปกติ</option>
                    <option value="low">ทั่วไป</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">มอบหมายให้</label>
                <select
                  value={form.target_group}
                  onChange={(e) => setForm({ ...form, target_group: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="ALL">ครูผู้สอนทุกคนในโรงเรียน</option>
                  {SUBJECT_GROUPS.filter((g) => g !== 'ฝ่ายวิชาการ').map((g) => (
                    <option key={g} value={g}>
                      เฉพาะกลุ่มสาระฯ {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ลิงก์แบบฟอร์ม / โฟลเดอร์ Google Drive (ถ้ามี)
                </label>
                <input
                  value={form.reference_url}
                  onChange={(e) => setForm({ ...form, reference_url: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">คำชี้แจงเพิ่มเติม</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="รายละเอียดสิ่งที่ครูต้องแนบหรือดำเนินการ..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'กำลังสร้าง...' : 'บันทึกและมอบหมายงาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin: Inspect Submissions Modal */}
      {inspectTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">{inspectTask.title}</h3>
                <p className="text-xs text-slate-500">กำหนดส่ง {formatThaiDate(inspectTask.due_date)}</p>
              </div>
              <button onClick={() => setInspectTask(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100">
              {inspectSubs.map((s) => {
                const m = STATUS_META[s.status];
                return (
                  <div key={s.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-slate-900">{s.full_name}</span>
                        <span className="text-xs text-slate-500">({s.subject_group})</span>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${m.bg} ${m.text}`}>
                          {m.label}
                        </span>
                      </div>
                      {s.teacher_note && (
                        <p className="text-xs text-slate-600 mt-1">หมายเหตุครู: {s.teacher_note}</p>
                      )}
                      {s.admin_feedback && (
                        <p className="text-xs text-indigo-700 mt-0.5">ข้อเสนอแนะ: {s.admin_feedback}</p>
                      )}
                      {s.submission_url && (
                        <a
                          href={s.submission_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline mt-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          เปิดลิงก์ไฟล์งาน
                        </a>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => reviewSubmission(s.id, 'approved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        อนุมัติ
                      </button>
                      <button
                        onClick={() => reviewSubmission(s.id, 'revision')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        ขอแก้ไข
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Teacher: Submit Work Modal */}
      {submitTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">ส่งงาน / อัปเดตสถานะ</h3>
              <button onClick={() => setSubmitTask(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleTeacherSubmit} className="p-5 space-y-4 text-sm">
              <div className="bg-slate-50 p-3 rounded-xl">
                <div className="font-semibold text-slate-900">{submitTask.title}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  กำหนดส่ง {formatThaiDate(submitTask.due_date)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">สถานะการดำเนินงาน</label>
                <select
                  value={submitForm.status}
                  onChange={(e) =>
                    setSubmitForm({ ...submitForm, status: e.target.value as SubmissionStatus })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="submitted">ส่งงานแล้ว (รอฝ่ายวิชาการตรวจ)</option>
                  <option value="in_progress">กำลังดำเนินการ</option>
                  <option value="pending">ยังไม่เริ่ม</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ลิงก์ไฟล์งาน (Google Drive / PDF / Canva)
                </label>
                <input
                  value={submitForm.submission_url}
                  onChange={(e) => setSubmitForm({ ...submitForm, submission_url: e.target.value })}
                  placeholder="https://drive.google.com/..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุถึงครูวิชาการ</label>
                <textarea
                  rows={3}
                  value={submitForm.teacher_note}
                  onChange={(e) => setSubmitForm({ ...submitForm, teacher_note: e.target.value })}
                  placeholder="เช่น ส่งครบทุกห้องแล้ว หรือแจ้งรายละเอียดเพิ่มเติม..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitTask(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกการส่งงาน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
