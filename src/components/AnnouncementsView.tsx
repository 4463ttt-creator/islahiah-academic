import { useEffect, useState, type FormEvent } from 'react';
import { Megaphone, Pin, Plus, Trash2, X } from 'lucide-react';
import { api } from '../api';
import { formatThaiDate, type Announcement, type User } from '../types';

export default function AnnouncementsView({ user }: { user: User }) {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get<{ announcements: Announcement[] }>('/api/announcements');
      setItems(res.announcements);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    await api.post('/api/announcements', { title, content, pinned });
    setTitle('');
    setContent('');
    setPinned(false);
    setShowModal(false);
    await load();
  }

  async function handleDelete(id: number) {
    if (!window.confirm('ยืนยันการลบประกาศนี้?')) return;
    await api.del(`/api/announcements/${id}`);
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ประกาศและหนังสือแจ้งเวียนงานวิชาการ</h2>
          <p className="text-sm text-slate-500 mt-0.5">แจ้งข่าวสาร กำหนดการ และคำสั่งงานวิชาการถึงครูทุกคน</p>
        </div>
        {user.role === 'admin' && (
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            สร้างประกาศใหม่
          </button>
        )}
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-500">กำลังโหลดประกาศ...</div>
      ) : (
        <div className="space-y-4">
          {items.map((a) => (
            <div
              key={a.id}
              className={`bg-white rounded-2xl border p-5 shadow-sm ${
                a.pinned ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200/80'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {a.pinned ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                      <Pin className="w-3 h-3" />
                      ปักหมุด
                    </span>
                  ) : (
                    <Megaphone className="w-4 h-4 text-slate-400" />
                  )}
                  <h3 className="font-bold text-slate-900">{a.title}</h3>
                </div>
                {user.role === 'admin' && (
                  <button
                    onClick={() => handleDelete(a.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-sm text-slate-700 mt-2.5 whitespace-pre-line leading-relaxed">
                {a.content}
              </p>
              <div className="text-xs text-slate-400 mt-3">
                โดย {a.author_name || 'ฝ่ายวิชาการ'} • {formatThaiDate(a.created_at)}
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">สร้างประกาศงานวิชาการ</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หัวข้อประกาศ *</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">รายละเอียด *</label>
                <textarea
                  required
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="rounded"
                />
                ปักหมุดไว้ด้านบนสุด
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
                >
                  เผยแพร่ประกาศ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
