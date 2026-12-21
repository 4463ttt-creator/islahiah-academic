import { useEffect, useState, type FormEvent } from 'react';
import { UserPlus, KeyRound, Trash2, Shield, UserCheck, UserX, X } from 'lucide-react';
import { api } from '../api';
import { SUBJECT_GROUPS, type User } from '../types';

export default function TeachersView() {
  const [teachers, setTeachers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    username: '',
    password: '',
    full_name: '',
    subject_group: SUBJECT_GROUPS[0],
    position: 'ครูผู้สอน',
    role: 'teacher' as 'teacher' | 'admin',
    email: '',
    phone: '',
  });

  async function load() {
    setLoading(true);
    try {
      const res = await api.get<{ teachers: User[] }>('/api/teachers');
      setTeachers(res.teachers);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.post('/api/teachers', form);
      setShowAdd(false);
      setForm({
        username: '',
        password: '',
        full_name: '',
        subject_group: SUBJECT_GROUPS[0],
        position: 'ครูผู้สอน',
        role: 'teacher',
        email: '',
        phone: '',
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มบัญชีไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(u: User) {
    await api.put(`/api/teachers/${u.id}`, { active: u.active ? 0 : 1 });
    await load();
  }

  async function resetPassword(u: User) {
    const newPassword = window.prompt(`ตั้งรหัสผ่านใหม่สำหรับ ${u.full_name} (อย่างน้อย 6 ตัวอักษร):`);
    if (!newPassword) return;
    try {
      await api.post(`/api/teachers/${u.id}/reset-password`, { newPassword });
      window.alert('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    }
  }

  async function removeUser(u: User) {
    if (!window.confirm(`ยืนยันการลบบัญชี ${u.full_name}?`)) return;
    try {
      await api.del(`/api/teachers/${u.id}`);
      await load();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">จัดการบัญชีครูและสิทธิ์การใช้งาน</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            เพิ่มบัญชีครูใหม่ ตั้งรหัสผ่าน หรือระงับการใช้งาน • ระบบจะมอบหมายงานวิชาการที่เปิดอยู่ให้ครูใหม่อัตโนมัติ
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          เพิ่มบัญชีครูใหม่
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-slate-500">กำลังโหลดรายชื่อครู...</div>
        ) : (
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-xs">
                <th className="text-left p-3.5 font-semibold">ชื่อ-สกุล / ชื่อผู้ใช้</th>
                <th className="text-left p-3.5 font-semibold">กลุ่มสาระฯ / ตำแหน่ง</th>
                <th className="text-left p-3.5 font-semibold">สิทธิ์</th>
                <th className="text-left p-3.5 font-semibold">สถานะส่งงาน</th>
                <th className="text-right p-3.5 font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {teachers.map((u) => (
                <tr key={u.id} className={u.active ? '' : 'bg-slate-50 opacity-60'}>
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-900">{u.full_name}</div>
                    <div className="text-xs text-slate-500">
                      @{u.username} {u.phone ? `• ${u.phone}` : ''}
                    </div>
                  </td>
                  <td className="p-3.5">
                    <div className="text-slate-800">{u.subject_group}</div>
                    <div className="text-xs text-slate-500">{u.position}</div>
                  </td>
                  <td className="p-3.5">
                    {u.role === 'admin' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800">
                        <Shield className="w-3 h-3" />
                        แอดมินวิชาการ
                      </span>
                    ) : (
                      <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                        ครูผู้สอน
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-xs">
                    {u.role === 'admin' ? (
                      <span className="text-slate-400">ผู้ดูแลระบบ</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-700 font-semibold">
                          ผ่าน {u.approved_tasks ?? 0}/{u.total_tasks ?? 0}
                        </span>
                        {(u.pending_tasks ?? 0) > 0 && (
                          <span className="text-rose-600">(ค้าง {u.pending_tasks})</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => resetPassword(u)}
                        title="รีเซ็ตรหัสผ่าน"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => toggleActive(u)}
                        title={u.active ? 'ระงับบัญชีชั่วคราว' : 'เปิดใช้งานบัญชี'}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 cursor-pointer"
                      >
                        {u.active ? <UserCheck className="w-4 h-4" /> : <UserX className="w-4 h-4" />}
                      </button>
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => removeUser(u)}
                          title="ลบบัญชี"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">เพิ่มบัญชีครูใหม่</h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-5 space-y-3.5 text-sm">
              {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs px-3 py-2 rounded-xl">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อผู้ใช้ (Username) *</label>
                  <input
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="เช่น nattapong"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รหัสผ่านเริ่มต้น *</label>
                  <input
                    required
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="อย่างน้อย 6 ตัว"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ-นามสกุล *</label>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  placeholder="เช่น นายณัฐพงศ์ รักสอน"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">กลุ่มสาระการเรียนรู้ *</label>
                  <select
                    value={form.subject_group}
                    onChange={(e) => setForm({ ...form, subject_group: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {SUBJECT_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สิทธิ์การใช้งาน</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as 'teacher' | 'admin' })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="teacher">ครูผู้สอน</option>
                    <option value="admin">แอดมิน (ครูวิชาการ)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง</label>
                  <input
                    value={form.position}
                    onChange={(e) => setForm({ ...form, position: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">เบอร์โทรศัพท์</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="08x-xxx-xxxx"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'กำลังบันทึก...' : 'สร้างบัญชี'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
