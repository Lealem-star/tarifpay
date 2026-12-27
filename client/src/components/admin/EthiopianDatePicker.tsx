import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  ETHIOPIAN_MONTHS,
  ETHIOPIAN_WEEKDAYS,
  ethiopianToGregorianYmd,
  formatEthiopianDateYmd,
  getEthiopianMonthDays,
  getEthiopianWeekdayIndex,
  getTodayEthiopian,
  gregorianYmdToEthiopian,
} from '../../lib/ethiopianCalendar';
import type { Lang } from '../../types';

interface EthiopianDatePickerProps {
  value: string; // Gregorian YYYY-MM-DD used by backend API
  onChange: (gregorianYmd: string) => void;
  lang?: Lang;
  label?: string;
  placeholder?: string;
  align?: 'left' | 'right';
  className?: string;
}

export function EthiopianDatePicker({
  value,
  onChange,
  lang = 'en',
  label,
  placeholder,
  align = 'right',
  className = '',
}: EthiopianDatePickerProps) {
  const today = getTodayEthiopian();
  const initialEth = (value ? gregorianYmdToEthiopian(value) : null) ?? today;

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialEth.year);
  const [viewMonth, setViewMonth] = useState(initialEth.month);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!value) return;
    const parsed = gregorianYmdToEthiopian(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selectedEth = value ? gregorianYmdToEthiopian(value) : null;
  const daysInMonth = getEthiopianMonthDays(viewYear, viewMonth);
  const firstWeekday = getEthiopianWeekdayIndex(viewYear, viewMonth, 1);

  function prevMonth() {
    if (viewMonth === 1) {
      setViewMonth(13);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 13) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function pickDay(day: number) {
    const gYmd = ethiopianToGregorianYmd(viewYear, viewMonth, day);
    onChange(gYmd);
    setOpen(false);
  }

  const displayText = value
    ? formatEthiopianDateYmd(value, lang)
    : placeholder ?? (lang === 'am' ? 'ቀን ይምረጡ' : 'Select date');

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50/60"
      >
        <Calendar className="h-3.5 w-3.5 text-amber-600" />
        {label ? <span className="text-slate-500">{label}</span> : null}
        <span className="font-bold text-slate-900">{displayText}</span>
      </button>

      {open && (
        <div
          className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl`}
        >
          <div className="flex items-center justify-between gap-1 pb-2.5">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              aria-label="Previous Ethiopian month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-bold text-slate-900 outline-none"
              >
                {ETHIOPIAN_MONTHS.map((m, idx) => (
                  <option key={m.en} value={idx + 1}>
                    {lang === 'am' ? m.am : m.en}
                  </option>
                ))}
              </select>

              <input
                type="number"
                value={viewYear}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (Number.isFinite(next) && next >= 1900 && next <= 2200) {
                    setViewYear(next);
                  }
                }}
                className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center text-xs font-bold text-slate-900 outline-none"
              />
            </div>

            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              aria-label="Next Ethiopian month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[10px] font-bold text-slate-400">
            {ETHIOPIAN_WEEKDAYS.map((w) => (
              <div key={w.en} className="py-1">
                {lang === 'am' ? w.am : w.en}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-xs">
            {Array.from({ length: firstWeekday }).map((_, idx) => (
              <div key={`blank-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }, (_, idx) => idx + 1).map(
              (day) => {
                const isSelected =
                  selectedEth?.year === viewYear &&
                  selectedEth?.month === viewMonth &&
                  selectedEth?.day === day;
                const isToday =
                  today.year === viewYear &&
                  today.month === viewMonth &&
                  today.day === day;

                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => pickDay(day)}
                    className={`flex h-8 w-full items-center justify-center rounded-lg font-semibold transition ${
                      isSelected
                        ? 'bg-[#0B2239] font-bold text-white'
                        : isToday
                          ? 'border border-amber-400 bg-amber-50 font-bold text-amber-900'
                          : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {day}
                  </button>
                );
              },
            )}
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
            <span className="font-medium text-slate-400">
              {lang === 'am' ? 'የኢትዮጵያ ዘመን አቆጣጠር' : 'Ethiopian Calendar (E.C.)'}
            </span>
            <button
              type="button"
              onClick={() => {
                setViewYear(today.year);
                setViewMonth(today.month);
                onChange(today.gregorianYmd);
                setOpen(false);
              }}
              className="rounded-lg bg-amber-100 px-2.5 py-1 font-bold text-amber-900 hover:bg-amber-200"
            >
              {lang === 'am' ? 'ዛሬ' : 'Today'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
