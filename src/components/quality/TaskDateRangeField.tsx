'use client';

import { CalendarRange } from 'lucide-react';

interface TaskDateRangeFieldProps {
  startDate: string;
  endDate: string;
  onChangeStart: (value: string) => void;
  onChangeEnd: (value: string) => void;
  summary: string | null;
}

/** Today as YYYY-MM-DD in the user's local time (what <input type=date> expects). */
function todayLocal() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function TaskDateRangeField({
  startDate,
  endDate,
  onChangeStart,
  onChangeEnd,
  summary,
}: TaskDateRangeFieldProps) {
  const today = todayLocal();
  return (
    <div>
      <label className="gv-label flex items-center gap-1.5">
        <CalendarRange size={12} />
        Date Range <span className="text-red-400">*</span>
      </label>
      <div className="gv-card p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="gv-eyebrow block mb-1.5">Start date</span>
            <input
              type="date"
              value={startDate}
              min={today}
              onChange={(e) => onChangeStart(e.target.value)}
              className="gv-input scheme-dark"
            />
          </div>
          <div>
            <span className="gv-eyebrow block mb-1.5">End date</span>
            <input
              type="date"
              value={endDate}
              min={startDate && startDate > today ? startDate : today}
              onChange={(e) => onChangeEnd(e.target.value)}
              className="gv-input scheme-dark"
            />
          </div>
        </div>
        {summary && (
          <p className="text-xs text-(--gv-brand) flex items-center gap-1.5">
            <CalendarRange size={11} /> {summary}
          </p>
        )}
      </div>
    </div>
  );
}