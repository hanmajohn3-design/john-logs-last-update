import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, X, Target, Dumbbell, StickyNote, CalendarDays } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function getPHDateParts(date: Date = new Date()) {
  const str = date.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const [y, m, d] = str.split("-").map(Number);
  return { year: y, month: m, day: d };
}

function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatDisplayDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d, 12);
  return dt.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

interface CalendarEvent {
  date: string;
  target: string;
  exercises: string[];
  notes: string;
}

const TARGET_COLORS: Record<string, string> = {
  "leg day": "#7c5cff",
  "push day": "#38bdf8",
  "pull day": "#22c55e",
  "upper body": "#ec4899",
  "lower body": "#f59e0b",
  "chest": "#38bdf8",
  "back": "#22c55e",
  "shoulders": "#a78bfa",
  "arms": "#f97316",
  "cardio": "#f59e0b",
  "rest day": "#64748b",
  "full body": "#7c5cff",
  "push": "#38bdf8",
  "pull": "#22c55e",
};

function getTargetColor(target: string): string {
  const lower = target.toLowerCase();
  for (const [key, color] of Object.entries(TARGET_COLORS)) {
    if (lower.includes(key)) return color;
  }
  return "#7c5cff";
}

function EventPopup({ event, onClose }: { event: CalendarEvent; onClose: () => void }) {
  const color = getTargetColor(event.target);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{ backdropFilter: "blur(12px)", background: "rgba(11,15,23,0.8)" }}
      onClick={onClose}
      data-testid="calendar-event-popup"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.88, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.88, y: 24 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-md rounded-2xl overflow-hidden"
        style={{
          background: "linear-gradient(160deg, rgba(15,22,36,0.98), rgba(11,15,23,0.98))",
          border: `1px solid ${color}30`,
          boxShadow: `0 0 60px ${color}20, 0 20px 60px rgba(0,0,0,0.6)`,
          maxHeight: "85vh",
        }}
        onClick={e => e.stopPropagation()}
      >
        <div
          className="absolute top-0 left-0 right-0 h-0.5"
          style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)` }}
        />

        <div className="p-5">
          <div className="flex items-start justify-between mb-4 gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider mb-1" style={{ color: `${color}99` }}>
                {formatDisplayDate(event.date)}
              </p>
              <div className="flex items-center gap-2">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: `${color}18`, border: `1px solid ${color}30` }}
                >
                  <Target size={14} style={{ color }} />
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest font-bold" style={{ color: `${color}80` }}>Target</p>
                  <h3 className="text-[16px] font-extrabold text-white leading-tight">{event.target}</h3>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-200 hover:bg-white/10"
              data-testid="button-close-calendar-popup"
            >
              <X size={16} className="text-white/50" />
            </button>
          </div>

          <div className="h-px mb-4" style={{ background: `linear-gradient(90deg, transparent, ${color}20, transparent)` }} />

          {event.exercises && event.exercises.length > 0 && (
            <div className="mb-4">
              <div className="flex items-center gap-2 mb-3">
                <div
                  className="w-5 h-5 rounded-md flex items-center justify-center"
                  style={{ background: `${color}15`, border: `1px solid ${color}25` }}
                >
                  <Dumbbell size={11} style={{ color }} />
                </div>
                <p className="text-[11px] uppercase tracking-widest font-bold text-white/50">Exercises</p>
              </div>
              <div
                className="rounded-xl p-3 overflow-y-auto"
                style={{ background: "rgba(18,27,44,0.7)", border: "1px solid rgba(255,255,255,0.06)", maxHeight: "40vh" }}
              >
                <ul className="space-y-2">
                  {event.exercises.map((ex, i) => (
                    <motion.li
                      key={i}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.04, duration: 0.2 }}
                      className="flex items-start gap-2.5 text-[13px] text-white/80 leading-relaxed"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0"
                        style={{ backgroundColor: color, boxShadow: `0 0 6px ${color}60` }}
                      />
                      {ex}
                    </motion.li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {event.exercises.length === 0 && (
            <div
              className="rounded-xl p-4 text-center mb-4"
              style={{ background: "rgba(18,27,44,0.5)", border: "1px solid rgba(255,255,255,0.04)" }}
            >
              <p className="text-[12px] text-white/30 italic">No exercises planned yet.</p>
              <p className="text-[10px] text-white/20 mt-1">Ask the AI to add exercises for this day.</p>
            </div>
          )}

          {event.notes && (
            <div
              className="rounded-xl p-3"
              style={{ background: `${color}08`, border: `1px solid ${color}15` }}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <StickyNote size={11} style={{ color: `${color}99` }} />
                <p className="text-[10px] uppercase tracking-widest font-bold" style={{ color: `${color}70` }}>Notes</p>
              </div>
              <p className="text-[12px] text-white/60 leading-relaxed">{event.notes}</p>
            </div>
          )}
        </div>

        <div
          className="px-5 py-3 flex items-center justify-between border-t border-white/[0.05]"
          style={{ background: "rgba(255,255,255,0.02)" }}
        >
          <p className="text-[10px] text-white/20">Manage via AI — e.g. "update March 20 workout"</p>
          <div
            className="text-[10px] font-semibold px-2.5 py-1 rounded-full"
            style={{ background: `${color}15`, color, border: `1px solid ${color}25` }}
          >
            {event.exercises.length} exercise{event.exercises.length !== 1 ? "s" : ""}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function WorkoutCalendar() {
  const today = getPHDateParts();
  const [viewYear, setViewYear] = useState(today.year);
  const [viewMonth, setViewMonth] = useState(today.month);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const queryClient = useQueryClient();

  const { data: events, isLoading } = useQuery<CalendarEvent[]>({
    queryKey: ["/api/calendar"],
    staleTime: 30000,
  });

  const eventMap = useCallback((): Record<string, CalendarEvent> => {
    if (!events) return {};
    const map: Record<string, CalendarEvent> = {};
    for (const ev of events) { map[ev.date] = ev; }
    return map;
  }, [events]);

  const prevMonth = () => {
    if (viewMonth === 1) { setViewYear(y => y - 1); setViewMonth(12); }
    else setViewMonth(m => m - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 12) { setViewYear(y => y + 1); setViewMonth(1); }
    else setViewMonth(m => m + 1);
  };

  const getDaysInMonth = (year: number, month: number) => new Date(year, month, 0).getDate();
  const getFirstDayOfWeek = (year: number, month: number) => new Date(year, month - 1, 1).getDay();

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDOW = getFirstDayOfWeek(viewYear, viewMonth);
  const map = eventMap();

  const isToday = (day: number) =>
    day === today.day && viewMonth === today.month && viewYear === today.year;

  const handleDayClick = (day: number) => {
    const key = formatDateKey(viewYear, viewMonth, day);
    const ev = map[key];
    if (ev) setSelectedEvent(ev);
  };

  useEffect(() => {
    const handler = () => queryClient.invalidateQueries({ queryKey: ["/api/calendar"] });
    window.addEventListener("calendar-updated", handler);
    return () => window.removeEventListener("calendar-updated", handler);
  }, [queryClient]);

  const totalCells = Math.ceil((firstDOW + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const dayNum = i - firstDOW + 1;
    return dayNum >= 1 && dayNum <= daysInMonth ? dayNum : null;
  });

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        className="glass-panel p-4"
        data-testid="workout-calendar"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#7c5cff]/20 to-[#38bdf8]/10 flex items-center justify-center">
              <CalendarDays size={12} className="text-[#7c5cff]" />
            </div>
            <h3 className="text-sm font-bold text-white/90 uppercase tracking-wider">Workout Calendar</h3>
            {isLoading && (
              <div className="w-1.5 h-1.5 rounded-full bg-[#7c5cff] animate-pulse" />
            )}
          </div>
          <div className="flex items-center gap-1">
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={prevMonth}
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors duration-200 text-white/50 hover:text-white"
              data-testid="button-calendar-prev"
            >
              <ChevronLeft size={15} />
            </motion.button>
            <AnimatePresence mode="wait">
              <motion.span
                key={`${viewYear}-${viewMonth}`}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.18 }}
                className="text-[12px] font-bold text-white/80 min-w-[110px] text-center"
              >
                {MONTH_NAMES[viewMonth - 1]} {viewYear}
              </motion.span>
            </AnimatePresence>
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={nextMonth}
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 transition-colors duration-200 text-white/50 hover:text-white"
              data-testid="button-calendar-next"
            >
              <ChevronRight size={15} />
            </motion.button>
          </div>
        </div>

        <div className="grid grid-cols-7 mb-2">
          {DAYS_OF_WEEK.map(d => (
            <div key={d} className="text-center text-[10px] font-bold uppercase tracking-wider text-white/25 py-1">
              {d}
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${viewYear}-${viewMonth}`}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
            className="grid grid-cols-7 gap-1"
          >
            {cells.map((day, i) => {
              if (!day) return <div key={`empty-${i}`} />;
              const dateKey = formatDateKey(viewYear, viewMonth, day);
              const ev = map[dateKey];
              const color = ev ? getTargetColor(ev.target) : null;
              const today_ = isToday(day);
              const isPast = (() => {
                if (viewYear < today.year) return true;
                if (viewYear > today.year) return false;
                if (viewMonth < today.month) return true;
                if (viewMonth > today.month) return false;
                return day < today.day;
              })();

              return (
                <motion.button
                  key={dateKey}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.92 }}
                  onClick={() => ev ? handleDayClick(day) : undefined}
                  className={`relative aspect-square rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all duration-200 text-[12px] font-semibold select-none
                    ${ev ? "cursor-pointer" : "cursor-default"}
                    ${today_ ? "ring-1 ring-[#7c5cff]/60" : ""}
                    ${isPast && !today_ ? "opacity-40" : ""}
                  `}
                  style={{
                    background: today_
                      ? "linear-gradient(135deg, rgba(124,92,255,0.25), rgba(56,189,248,0.15))"
                      : ev
                        ? `${color}12`
                        : "rgba(255,255,255,0.025)",
                    border: today_
                      ? "1px solid rgba(124,92,255,0.4)"
                      : ev
                        ? `1px solid ${color}25`
                        : "1px solid rgba(255,255,255,0.04)",
                  }}
                  data-testid={`calendar-day-${dateKey}`}
                >
                  <span
                    className={`leading-none ${today_ ? "text-[#a78bfa]" : ev ? "text-white/90" : "text-white/35"}`}
                    style={{ fontSize: "clamp(10px,2.5vw,13px)" }}
                  >
                    {day}
                  </span>
                  {ev && color && (
                    <span
                      className="w-1 h-1 rounded-full flex-shrink-0"
                      style={{ backgroundColor: color, boxShadow: `0 0 4px ${color}` }}
                    />
                  )}
                </motion.button>
              );
            })}
          </motion.div>
        </AnimatePresence>

        {events && events.filter(ev => {
          const [y, m] = ev.date.split("-").map(Number);
          return y === viewYear && m === viewMonth;
        }).length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/[0.05]">
            <p className="text-[10px] text-white/25 font-medium mb-2 uppercase tracking-wider">This month</p>
            <div className="flex flex-wrap gap-1.5">
              {events
                .filter(ev => { const [y, m] = ev.date.split("-").map(Number); return y === viewYear && m === viewMonth; })
                .sort((a, b) => a.date.localeCompare(b.date))
                .map(ev => {
                  const color = getTargetColor(ev.target);
                  const day = parseInt(ev.date.split("-")[2]);
                  return (
                    <motion.button
                      key={ev.date}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setSelectedEvent(ev)}
                      className="text-[10px] font-semibold px-2 py-1 rounded-lg transition-all duration-200"
                      style={{ background: `${color}12`, color, border: `1px solid ${color}25` }}
                      data-testid={`calendar-chip-${ev.date}`}
                    >
                      {day} – {ev.target}
                    </motion.button>
                  );
                })}
            </div>
          </div>
        )}

        <p className="text-[10px] text-white/20 mt-3 text-center">
          Tap a highlighted day to view · Manage via AI chat
        </p>
      </motion.div>

      <AnimatePresence>
        {selectedEvent && (
          <EventPopup event={selectedEvent} onClose={() => setSelectedEvent(null)} />
        )}
      </AnimatePresence>
    </>
  );
}
