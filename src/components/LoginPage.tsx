import { useState, type FormEvent } from 'react';
import { GraduationCap, Lock, User as UserIcon, ShieldCheck, Users } from 'lucide-react';
import { api } from '../api';
import type { User } from '../types';

interface LoginPageProps {
  onLogin: (user: User) => void;
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post<{ user: User }>('/api/auth/login', { username, password });
      onLogin(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(u: string, p: string) {
    setUsername(u);
    setPassword(p);
    setError('');
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/80">
        <div className="bg-gradient-to-r from-indigo-700 to-teal-600 px-6 py-7 text-white text-center">
          <div className="w-14 h-14 bg-white/15 backdrop-blur rounded-2xl flex items-center justify-center mx-auto mb-3 border border-white/25">
            <GraduationCap className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">ระบบติดตามงานวิชาการ โรงเรียนอิสลาฮียะห์</h1>
          <p className="text-indigo-100 text-sm mt-1">Academic Affairs Hub • ศูนย์รวมงานวิชาการในที่เดียว</p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-2.5 rounded-xl">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">อีเมลครู / ชื่อผู้ใช้</label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="เช่น sonsamara@gmail.com"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">รหัสผ่าน</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                required
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-xl transition cursor-pointer shadow-sm"
          >
            {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>

          <div className="pt-3 border-t border-slate-100">
            <p className="text-xs text-slate-500 text-center mb-2.5">ทดลองเข้าใช้งาน (รหัสผ่านครูเริ่มต้น 123456)</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('4463ttt@gmail.com', 'admin1234')}
                className="flex items-center justify-center gap-1.5 text-xs font-medium py-2 px-3 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/70 transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                แอดมิน (ครูวิชาการ)
              </button>
              <button
                type="button"
                onClick={() => fillDemo('sonsamara@gmail.com', '123456')}
                className="flex items-center justify-center gap-1.5 text-xs font-medium py-2 px-3 rounded-xl bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/70 transition cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                ครูผู้สอน (ตัวอย่าง)
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
