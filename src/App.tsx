import { useEffect, useState, type FormEvent } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  Table2,
  Calendar,
  Users,
  UserCheck,
  BookOpenCheck,
  FileCheck2,
  Megaphone,
  FileSpreadsheet,
  LogOut,
  GraduationCap,
  Menu,
  X,
  KeyRound,
} from 'lucide-react';
import { api } from './api';
import type { User } from './types';
import LoginPage from './components/LoginPage';
import DashboardView from './components/DashboardView';
import MatrixView from './components/MatrixView';
import TasksView from './components/TasksView';
import CalendarView from './components/CalendarView';
import TeachersView from './components/TeachersView';
import AnnouncementsView from './components/AnnouncementsView';
import GoogleSheetsView from './components/GoogleSheetsView';
import AttendanceView from './components/AttendanceView';
import StudentAttendanceView from './components/StudentAttendanceView';
import PorPorView from './components/PorPorView';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Change password modal
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState('');

  useEffect(() => {
    api
      .get<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  async function handleLogout() {
    await api.post('/api/auth/logout');
    setUser(null);
    setActiveTab('dashboard');
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwdMsg('');
    try {
      await api.post('/api/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setShowPwdModal(false);
      window.alert('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
    } catch (err) {
      setPwdMsg(err instanceof Error ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        กำลังตรวจสอบสิทธิ์การเข้าใช้งาน...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onLogin={(u) => setUser(u)} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'แดชบอร์ดภาพรวม', icon: LayoutDashboard, adminOnly: false },
    {
      id: 'attendance',
      label: user.role === 'admin' ? 'ติดตามการเช็คชื่อครู' : 'การเช็คชื่อของฉัน',
      icon: UserCheck,
      adminOnly: false,
    },
    { id: 'students', label: 'สรุปการมาเรียนนักเรียน', icon: BookOpenCheck, adminOnly: true },
    { id: 'porpor', label: 'ติดตาม ปพ.ออนไลน์', icon: FileCheck2, adminOnly: true },
    { id: 'matrix', label: 'ตารางเช็กส่งงานครู', icon: Table2, adminOnly: true },
    {
      id: 'tasks',
      label: user.role === 'admin' ? 'จัดการงานวิชาการ' : 'งานวิชาการของฉัน',
      icon: ClipboardCheck,
      adminOnly: false,
    },
    {
      id: 'calendar',
      label: user.role === 'admin' ? 'ปฏิทินกำหนดส่งงาน' : 'ปฏิทินส่งงานและโรงเรียน',
      icon: Calendar,
      adminOnly: false,
    },
    { id: 'announcements', label: 'ประกาศวิชาการ', icon: Megaphone, adminOnly: false },
    { id: 'teachers', label: 'จัดการรายชื่อครู', icon: Users, adminOnly: true },
    { id: 'sheets', label: 'เชื่อมต่อ Google Sheets', icon: FileSpreadsheet, adminOnly: true },
  ].filter((item) => !item.adminOnly || user.role === 'admin');

  function selectTab(id: string) {
    setActiveTab(id);
    setMobileMenuOpen(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 bg-slate-900 text-slate-100 shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-teal-500 flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-sm leading-tight truncate">งานวิชาการโรงเรียน</h1>
            <p className="text-[11px] text-slate-400 truncate">Academic Affairs Hub</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => selectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="bg-slate-800/80 rounded-xl p-3">
            <div className="text-xs font-semibold text-white truncate">{user.full_name}</div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {user.role === 'admin' ? 'แอดมิน (ครูวิชาการ)' : user.subject_group}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowPwdModal(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              รหัสผ่าน
            </button>
            <button
              onClick={handleLogout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 text-xs py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              ออกระบบ
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="md:hidden bg-slate-900 text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-6 h-6 text-teal-400" />
            <span className="font-bold text-sm">งานวิชาการโรงเรียน</span>
          </div>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        {mobileMenuOpen && (
          <div className="md:hidden bg-slate-900 text-white px-3 pb-4 space-y-1 border-b border-slate-800">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm ${
                    activeTab === item.id ? 'bg-indigo-600 text-white' : 'text-slate-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-rose-300"
            >
              <LogOut className="w-4 h-4" />
              ออกจากระบบ ({user.full_name})
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && <DashboardView user={user} onNavigate={selectTab} />}
          {activeTab === 'attendance' && <AttendanceView user={user} />}
          {activeTab === 'students' && user.role === 'admin' && <StudentAttendanceView />}
          {activeTab === 'porpor' && user.role === 'admin' && <PorPorView user={user} />}
          {activeTab === 'matrix' && user.role === 'admin' && <MatrixView />}
          {activeTab === 'tasks' && <TasksView user={user} />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'announcements' && <AnnouncementsView user={user} />}
          {activeTab === 'teachers' && user.role === 'admin' && <TeachersView />}
          {activeTab === 'sheets' && user.role === 'admin' && <GoogleSheetsView />}
        </main>
      </div>

      {/* Change Password Modal */}
      {showPwdModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">เปลี่ยนรหัสผ่าน</h3>
              <button onClick={() => setShowPwdModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-5 space-y-3.5 text-sm">
              {pwdMsg && (
                <div className="bg-rose-50 text-rose-700 text-xs px-3 py-2 rounded-xl">{pwdMsg}</div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รหัสผ่านเดิม</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPwdModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  บันทึกรหัสผ่านใหม่
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
