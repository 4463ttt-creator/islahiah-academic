export type UserRole = 'admin' | 'teacher';

export type SubmissionStatus =
  | 'pending'
  | 'in_progress'
  | 'submitted'
  | 'revision'
  | 'approved';

export type TaskPriority = 'high' | 'normal' | 'low';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  subject_group: string;
  position: string;
  email: string;
  phone: string;
  active: number;
  created_at?: string;
  total_tasks?: number;
  approved_tasks?: number;
  submitted_tasks?: number;
  pending_tasks?: number;
}

export interface AcademicTask {
  id: number;
  title: string;
  description: string;
  category: string;
  academic_term: string;
  due_date: string;
  priority: TaskPriority;
  target_group: string;
  reference_url: string;
  created_at: string;
  // Admin aggregate counts
  total_assigned?: number;
  approved_count?: number;
  submitted_count?: number;
  revision_count?: number;
  in_progress_count?: number;
  pending_count?: number;
  // Teacher own submission fields
  submission_id?: number;
  my_status?: SubmissionStatus;
  my_submission_url?: string;
  my_teacher_note?: string;
  my_admin_feedback?: string;
  my_submitted_at?: string | null;
  my_reviewed_at?: string | null;
}

export interface Submission {
  id: number;
  task_id: number;
  teacher_id: number;
  status: SubmissionStatus;
  submission_url: string;
  teacher_note: string;
  admin_feedback: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  updated_at?: string;
  full_name?: string;
  username?: string;
  subject_group?: string;
  position?: string;
}

export interface Announcement {
  id: number;
  title: string;
  content: string;
  pinned: number;
  author_name?: string;
  created_at: string;
}

export const SUBJECT_GROUPS = [
  'ภาษาไทย',
  'คณิตศาสตร์',
  'วิทยาศาสตร์และเทคโนโลยี',
  'สังคมศึกษาฯ',
  'สุขศึกษาและพลศึกษา',
  'ศิลปะ',
  'การงานอาชีพ',
  'ภาษาต่างประเทศ',
  'กิจกรรมพัฒนาผู้เรียน',
  'ฝ่ายวิชาการ',
];

export const TASK_CATEGORIES = [
  'แผนการสอน',
  'ข้อสอบ/วัดผล',
  'ปพ.5/ส่งเกรด',
  'นิเทศการสอน/PLC',
  'หลักสูตร/โครงสร้างรายวิชา',
  'โครงการวิชาการ',
  'อื่นๆ',
];

export const STATUS_META: Record<
  SubmissionStatus,
  { label: string; bg: string; text: string; dot: string }
> = {
  pending: {
    label: 'ยังไม่ส่ง',
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    dot: 'bg-slate-400',
  },
  in_progress: {
    label: 'กำลังดำเนินการ',
    bg: 'bg-sky-100',
    text: 'text-sky-700',
    dot: 'bg-sky-500',
  },
  submitted: {
    label: 'ส่งแล้ว (รอตรวจ)',
    bg: 'bg-amber-100',
    text: 'text-amber-800',
    dot: 'bg-amber-500',
  },
  revision: {
    label: 'ขอแก้ไข',
    bg: 'bg-rose-100',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
  },
  approved: {
    label: 'ตรวจผ่านแล้ว',
    bg: 'bg-emerald-100',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
  },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; cls: string }> = {
  high: { label: 'ด่วน', cls: 'bg-rose-50 text-rose-700 border border-rose-200' },
  normal: { label: 'ปกติ', cls: 'bg-indigo-50 text-indigo-700 border border-indigo-200' },
  low: { label: 'ทั่วไป', cls: 'bg-slate-100 text-slate-600 border border-slate-200' },
};

export function formatThaiDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const months = [
    'ม.ค.',
    'ก.พ.',
    'มี.ค.',
    'เม.ย.',
    'พ.ค.',
    'มิ.ย.',
    'ก.ค.',
    'ส.ค.',
    'ก.ย.',
    'ต.ค.',
    'พ.ย.',
    'ธ.ค.',
  ];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
}
