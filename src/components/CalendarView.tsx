import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../api';
import { PRIORITY_META, type AcademicTask } from '../types';

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export default function CalendarView() {
  const [tasks, setTasks] = useState<AcademicTask[]>([]);
  const [holidays, setHolidays] = useState<Array<{ id: number; holiday_date: string; reason: string }>>([]);
  const [current, setCurrent] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  useEffect(() => {
    api.get<{ tasks: AcademicTask[] }>('/api/tasks').then((res) => setTasks(res.tasks));
    api
      .get<{ holidays: Array<{ id: number; holiday_date: string; reason: string }> }>('/api/attendance/holidays')
      .then((res) => setHolidays(res.holidays || []))
      .catch(() => {});
  }, []);

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of holidays) {
      map.set(h.holiday_date, h.reason);
    }
    return map;
  }, [holidays]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, AcademicTask[]>();
    for (const t of tasks) {
      const list = map.get(t.due_date) || [];
      list.push(t);
      map.set(t.due_date, list);
    }
    return map;
  }, [tasks]);

  const firstDay = new Date(current.year, current.month, 1).getDay();
  const daysInMonth = new Date(current.year, current.month + 1, 0).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);

  function prevMonth() {
    setCurrent((c) =>
      c.month === 0 ? { year: c.year - 1, month: 11 } : { year: c.year, month: c.month - 1 }
    );
  }

  function nextMonth() {
    setCurrent((c) =>
      c.month === 11 ? { year: c.year + 1, month: 0 } : { year: c.year, month: c.month + 1 }
    );
  }

  const cells: Array<number | null> = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ปฏิทินกำหนดส่งงานและปฏิทินโรงเรียน</h2>
          <p className="text-sm text-slate-500 mt-0.5">แสดงวันครบกำหนดส่งงานวิชาการและวันหยุดพิเศษ/กิจกรรมของโรงเรียน</p>
        </div>
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-2 py-1.5 shadow-xs">
          <button
            onClick={prevMonth}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold text-slate-800 min-w-[140px] text-center">
            {THAI_MONTHS[current.month]} {current.year + 543}
          </span>
          <button
            onClick={nextMonth}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="grid grid-cols-7 bg-slate-50 border-b border-slate-200">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-2.5 text-center text-xs font-semibold text-slate-600">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
          {cells.map((day, idx) => {
            if (!day) {
              return <div key={`empty-${idx}`} className="min-h-[96px] bg-slate-50/40" />;
            }
            const dateStr = `${current.year}-${String(current.month + 1).padStart(2, '0')}-${String(
              day
            ).padStart(2, '0')}`;
            const dayTasks = tasksByDate.get(dateStr) || [];
            const holidayReason = holidaysByDate.get(dateStr);
            const isToday = dateStr === todayStr;

            return (
              <div key={dateStr} className={`min-h-[96px] p-2 align-top ${holidayReason ? 'bg-amber-50/40' : ''}`}>
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`text-xs font-semibold w-6 h-6 flex items-center justify-center rounded-full ${
                      isToday ? 'bg-indigo-600 text-white' : 'text-slate-700'
                    }`}
                  >
                    {day}
                  </span>
                </div>
                <div className="space-y-1">
                  {holidayReason && (
                    <div
                      title={`วันหยุด/กิจกรรมโรงเรียน: ${holidayReason}`}
                      className="text-[11px] leading-tight px-1.5 py-1 rounded-md truncate font-semibold bg-amber-100 text-amber-900 border border-amber-200"
                    >
                      หยุด: {holidayReason}
                    </div>
                  )}
                  {dayTasks.map((t) => {
                    const pr = PRIORITY_META[t.priority] || PRIORITY_META.normal;
                    return (
                      <div
                        key={t.id}
                        title={`${t.title} (${t.category})`}
                        className={`text-[11px] leading-tight px-1.5 py-1 rounded-md truncate font-medium ${pr.cls}`}
                      >
                        {t.title}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
