import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Search,
  ArrowRightLeft,
  Sparkles,
  Bell,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  Moon,
  Sun,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  NEPALI_MONTHS,
  NEPALI_WEEKDAYS,
  SUPPORTED_BS_YEARS,
  adToBs,
  bsToAd,
  buildBsMonthGrid,
  formatAdIso,
  getAllEventsForBsYear,
  getDaysInBsMonth,
  getEventsForBsMonth,
  getLunarPanchanga,
  toNepaliDigits,
} from '../../data/nepaliCalendar';
import {
  subscribeToPersonalCalendarEvents,
  createPersonalCalendarEvent,
  deletePersonalCalendarEvent,
} from '../../services/calendarService';
import { AdCampaign, CalendarEvent } from '../../types';
import { SponsoredBannerAd } from '../Ads/SponsoredBannerAd';
import { GoogleAdSenseUnit } from '../Ads/GoogleAdSenseUnit';

const PATRO_BANNER_SRC = '/src/assets/images/nepali_patro_banner_1795145566841.jpg';

const CATEGORY_LABELS: Record<CalendarEvent['category'], string> = {
  personal: 'Personal',
  birthday: 'Birthday',
  festival: 'Festival',
  meeting: 'Meeting',
  reminder: 'Reminder',
};

interface NepaliCalendarViewProps {
  bannerAd?: AdCampaign;
  alreadyEarnedToday?: boolean;
  onWatchRewardedAd?: (ad: AdCampaign) => void;
}

export const NepaliCalendarView: React.FC<NepaliCalendarViewProps> = ({
  bannerAd,
  alreadyEarnedToday,
  onWatchRewardedAd,
}) => {
  const { currentUser } = useAuth();
  const todayAd = useMemo(() => new Date(), []);
  const todayBs = useMemo(() => adToBs(todayAd), [todayAd]);
  const todayPanchanga = useMemo(() => getLunarPanchanga(todayAd), [todayAd]);

  const [viewMode, setViewMode] = useState<'patro' | 'holidays' | 'converter' | 'my_events'>('patro');
  const [bsYear, setBsYear] = useState<number>(todayBs.year);
  const [bsMonth, setBsMonth] = useState<number>(todayBs.month);
  const [selectedDay, setSelectedDay] = useState<number>(todayBs.day);

  // Personal events from Firestore
  const [personalEvents, setPersonalEvents] = useState<CalendarEvent[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [eventCategory, setEventCategory] = useState<CalendarEvent['category']>('reminder');
  const [eventTime, setEventTime] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Holidays directory filters
  const [holidayFilter, setHolidayFilter] = useState<'all' | 'public_holiday' | 'festival' | 'cultural'>('all');
  const [holidaySearch, setHolidaySearch] = useState('');
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  // BS <-> AD Date Converter state
  const [convBsYear, setConvBsYear] = useState(todayBs.year);
  const [convBsMonth, setConvBsMonth] = useState(todayBs.month);
  const [convBsDay, setConvBsDay] = useState(todayBs.day);
  const [convAdInput, setConvAdInput] = useState(() => formatAdIso(todayAd));

  useEffect(() => {
    if (!currentUser) return;
    const unsub = subscribeToPersonalCalendarEvents(currentUser.uid, (items) => {
      setPersonalEvents(items);
    });
    return () => unsub();
  }, [currentUser?.uid]);

  useEffect(() => {
    if (feedback?.type !== 'success') return;
    const t = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const { leadingEmpty, cells } = useMemo(
    () => buildBsMonthGrid(bsYear, bsMonth, todayAd),
    [bsYear, bsMonth, todayAd]
  );

  // Clamp selected day when switching months
  useEffect(() => {
    const maxDay = getDaysInBsMonth(bsYear, bsMonth);
    if (selectedDay > maxDay) {
      setSelectedDay(maxDay);
    }
  }, [bsYear, bsMonth, selectedDay]);

  const selectedCell = cells[selectedDay - 1] || cells[0];
  const selectedPanchanga = useMemo(
    () => (selectedCell ? getLunarPanchanga(selectedCell.adDate) : todayPanchanga),
    [selectedCell, todayPanchanga]
  );

  const monthHolidays = useMemo(
    () => getEventsForBsMonth(bsYear, bsMonth),
    [bsYear, bsMonth]
  );

  const yearHolidays = useMemo(() => {
    const all = getAllEventsForBsYear(bsYear);
    return all.filter((ev) => {
      if (holidayFilter === 'public_holiday' && !ev.isPublicHoliday) return false;
      if (holidayFilter === 'festival' && ev.category !== 'festival' && ev.category !== 'public_holiday') {
        return false;
      }
      if (holidayFilter === 'cultural' && ev.category !== 'cultural' && ev.category !== 'observance') {
        return false;
      }
      if (holidaySearch.trim()) {
        const q = holidaySearch.trim().toLowerCase();
        return (
          ev.titleEn.toLowerCase().includes(q) ||
          ev.titleNp.toLowerCase().includes(q) ||
          ev.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bsYear, holidayFilter, holidaySearch]);

  const personalEventsForSelectedDay = useMemo(
    () =>
      personalEvents.filter(
        (e) => e.bsYear === bsYear && e.bsMonth === bsMonth && e.bsDay === selectedDay
      ),
    [personalEvents, bsYear, bsMonth, selectedDay]
  );

  const personalEventsByDay = useMemo(() => {
    const map = new Map<number, CalendarEvent[]>();
    personalEvents
      .filter((e) => e.bsYear === bsYear && e.bsMonth === bsMonth)
      .forEach((e) => {
        const list = map.get(e.bsDay) || [];
        list.push(e);
        map.set(e.bsDay, list);
      });
    return map;
  }, [personalEvents, bsYear, bsMonth]);

  const activeMonthMeta = NEPALI_MONTHS[bsMonth - 1];
  const todayMonthMeta = NEPALI_MONTHS[todayBs.month - 1];
  const todayWeekday = NEPALI_WEEKDAYS[todayBs.weekday];

  const handlePrevMonth = () => {
    if (bsMonth === 1) {
      if (SUPPORTED_BS_YEARS.includes(bsYear - 1)) {
        setBsYear(bsYear - 1);
        setBsMonth(12);
        setSelectedDay(1);
      }
    } else {
      setBsMonth(bsMonth - 1);
      setSelectedDay(1);
    }
  };

  const handleNextMonth = () => {
    if (bsMonth === 12) {
      if (SUPPORTED_BS_YEARS.includes(bsYear + 1)) {
        setBsYear(bsYear + 1);
        setBsMonth(1);
        setSelectedDay(1);
      }
    } else {
      setBsMonth(bsMonth + 1);
      setSelectedDay(1);
    }
  };

  const handleJumpToToday = () => {
    setBsYear(todayBs.year);
    setBsMonth(todayBs.month);
    setSelectedDay(todayBs.day);
    setViewMode('patro');
  };

  const handleJumpToDate = (y: number, m: number, d: number) => {
    setBsYear(y);
    setBsMonth(m);
    setSelectedDay(d);
    setViewMode('patro');
  };

  const handleSavePersonalEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedCell || !eventTitle.trim() || savingEvent) return;

    setSavingEvent(true);
    setFeedback(null);
    try {
      await createPersonalCalendarEvent({
        userId: currentUser.uid,
        bsYear,
        bsMonth,
        bsDay: selectedDay,
        adDate: selectedCell.adIso,
        title: eventTitle,
        description: eventDesc,
        category: eventCategory,
        reminderTime: eventTime,
      });
      setEventTitle('');
      setEventDesc('');
      setEventTime('');
      setShowAddForm(false);
      setFeedback({ type: 'success', text: 'Event saved to your Nepali Patro!' });
    } catch (err) {
      console.error('Failed to save calendar event:', err);
      setFeedback({ type: 'error', text: 'Could not save event. Please try again.' });
    } finally {
      setSavingEvent(false);
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await deletePersonalCalendarEvent(eventId);
      setFeedback({ type: 'success', text: 'Event removed.' });
    } catch (err) {
      console.error('Failed to delete event:', err);
      setFeedback({ type: 'error', text: 'Could not delete event.' });
    }
  };

  // Converter derived outputs
  const convertedAdFromBs = useMemo(() => {
    const safeDay = Math.min(convBsDay, getDaysInBsMonth(convBsYear, convBsMonth));
    return bsToAd(convBsYear, convBsMonth, safeDay);
  }, [convBsYear, convBsMonth, convBsDay]);

  const convertedBsFromAd = useMemo(() => {
    const parts = convAdInput.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return todayBs;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return adToBs(d);
  }, [convAdInput, todayBs]);

  return (
    <div className="max-w-6xl mx-auto py-5 px-3 sm:px-6 space-y-6">
      {/* Editorial Himalayan Nepali Patro Hero */}
      <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0A1328] text-white shadow-sm">
        {!bannerImgFailed && (
          <img
            src={PATRO_BANNER_SRC}
            alt="Kathmandu heritage pagoda at sunrise"
            referrerPolicy="no-referrer"
            onError={() => setBannerImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#090D16]/95 via-[#0A1328]/80 to-[#090D16]/45" />

        <div className="relative z-10 p-5 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
              <span>नेपाली पात्रो · Bikram Sambat {toNepaliDigits(todayBs.year)}</span>
              <span aria-hidden="true">&middot;</span>
              <span>Nepal Panchanga &amp; Holidays</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              {todayMonthMeta.nameNp} {toNepaliDigits(todayBs.day)}, {toNepaliDigits(todayBs.year)}
              <span className="block sm:inline sm:ml-3 text-base sm:text-xl font-semibold text-slate-200">
                {todayMonthMeta.nameEn} {todayBs.day}, {todayBs.year} BS
              </span>
            </h1>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-200/90">
              <span>{todayWeekday.fullNp} ({todayWeekday.fullEn})</span>
              <span aria-hidden="true">&middot;</span>
              <span className="font-mono tabular-nums">
                {todayAd.toLocaleDateString(undefined, {
                  weekday: 'short',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              <span aria-hidden="true">&middot;</span>
              <span className="inline-flex items-center gap-1.5 text-amber-200">
                {todayPanchanga.isFullMoon ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
                {todayPanchanga.pakshaNp} · {todayPanchanga.tithiNp}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleJumpToToday}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('patro');
                setShowAddForm(true);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DC143C] hover:bg-[#b81031] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Event</span>
            </button>
          </div>
        </div>
      </div>

      {/* Google AdSense Banner Unit (renders when VITE_ADSENSE_* is configured) */}
      <GoogleAdSenseUnit placement="banner" />

      {/* Sponsored Partner Banner */}
      {bannerAd && (
        <SponsoredBannerAd
          ad={bannerAd}
          alreadyEarnedToday={alreadyEarnedToday}
          onWatchRewardedAd={onWatchRewardedAd}
        />
      )}

      {/* Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto max-w-full">
          {(
            [
              { id: 'patro', label: 'Patro Calendar', icon: CalendarIcon },
              { id: 'holidays', label: `All Holidays (${yearHolidays.length})`, icon: Sparkles },
              { id: 'converter', label: 'BS ↔ AD Converter', icon: ArrowRightLeft },
              { id: 'my_events', label: `My Events (${personalEvents.length})`, icon: Bell },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Year Selector */}
        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="bs-year-select" className="text-slate-500 dark:text-slate-400 font-medium">
            BS Year
          </label>
          <select
            id="bs-year-select"
            value={bsYear}
            onChange={(e) => {
              setBsYear(Number(e.target.value));
              setSelectedDay(1);
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-mono font-bold tabular-nums focus:outline-none focus:border-[#003893]"
          >
            {SUPPORTED_BS_YEARS.map((y) => (
              <option key={y} value={y}>
                {y} BS ({toNepaliDigits(y)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* VIEW 1: INTERACTIVE MONTHLY PATRO */}
      {viewMode === 'patro' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Calendar Grid (7 columns on lg) */}
          <div className="lg:col-span-8 bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-6">
            {/* Month Controls */}
            <div className="flex items-center justify-between gap-3 mb-5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                aria-label="Previous Nepali month"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="text-center">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <select
                    aria-label="Select Nepali month"
                    value={bsMonth}
                    onChange={(e) => {
                      setBsMonth(Number(e.target.value));
                      setSelectedDay(1);
                    }}
                    className="bg-transparent text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {NEPALI_MONTHS.map((m) => (
                      <option
                        key={m.number}
                        value={m.number}
                        className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        {m.nameNp} · {m.nameEn}
                      </option>
                    ))}
                  </select>
                  <span className="text-lg sm:text-xl font-extrabold text-[#003893] dark:text-blue-400 font-mono tabular-nums">
                    {bsYear}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeMonthMeta.approxAd} &middot; {cells.length} days
                </p>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                aria-label="Next Nepali month"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2">
              {NEPALI_WEEKDAYS.map((wd) => (
                <div
                  key={wd.index}
                  className={`py-2 text-center text-[11px] sm:text-xs font-bold ${
                    wd.index === 6
                      ? 'text-[#DC143C] dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <span className="block">{wd.shortNp}</span>
                  <span className="text-[10px] font-medium opacity-80">{wd.shortEn}</span>
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {Array.from({ length: leadingEmpty }).map((_, idx) => (
                <div key={`empty-${idx}`} className="min-h-[62px] sm:min-h-[76px]" />
              ))}

              {cells.map((cell) => {
                const isSelected = cell.bsDay === selectedDay;
                const myDayEvents = personalEventsByDay.get(cell.bsDay) || [];
                const primaryHoliday = cell.events[0];

                return (
                  <button
                    key={cell.bsDay}
                    type="button"
                    onClick={() => setSelectedDay(cell.bsDay)}
                    className={`min-h-[62px] sm:min-h-[76px] p-1.5 sm:p-2 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer relative ${
                      isSelected
                        ? 'bg-[#003893] text-white border-[#003893] shadow-sm'
                        : cell.isToday
                        ? 'bg-blue-50 dark:bg-blue-950/40 border-[#003893] dark:border-blue-500 text-slate-900 dark:text-white'
                        : cell.hasPublicHoliday
                        ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/70 dark:border-rose-900/50 text-slate-900 dark:text-white hover:border-rose-400'
                        : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-200/70 dark:border-slate-800 text-slate-900 dark:text-slate-100 hover:border-slate-400 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1 w-full">
                      <span
                        className={`text-base sm:text-lg font-extrabold leading-none tabular-nums ${
                          isSelected
                            ? 'text-white'
                            : cell.hasPublicHoliday
                            ? 'text-[#DC143C] dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {toNepaliDigits(cell.bsDay)}
                      </span>
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          isSelected ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {cell.adDate.getDate()}
                      </span>
                    </div>

                    <div className="w-full space-y-0.5 overflow-hidden">
                      {primaryHoliday ? (
                        <p
                          className={`text-[9px] sm:text-[10px] font-semibold truncate leading-tight ${
                            isSelected
                              ? 'text-amber-200'
                              : primaryHoliday.isPublicHoliday
                              ? 'text-[#DC143C] dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {primaryHoliday.titleEn}
                        </p>
                      ) : (
                        <p
                          className={`hidden sm:block text-[9px] truncate ${
                            isSelected ? 'text-blue-200' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {cell.tithiNp}
                        </p>
                      )}

                      {myDayEvents.length > 0 && (
                        <div className="flex items-center gap-1">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? 'bg-amber-300' : 'bg-indigo-500'
                            }`}
                          />
                          <span
                            className={`text-[9px] font-semibold truncate ${
                              isSelected ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'
                            }`}
                          >
                            {myDayEvents.length} event{myDayEvents.length > 1 ? 's' : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Month Holidays Quick Strip */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Holidays &amp; Festivals in {activeMonthMeta.nameEn} {bsYear}
              </h3>
              {monthHolidays.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {monthHolidays.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedDay(ev.bsDay)}
                      className={`p-3 rounded-2xl border text-left transition-colors cursor-pointer flex items-start gap-3 ${
                        selectedDay === ev.bsDay
                          ? 'bg-blue-50 dark:bg-blue-950/30 border-[#003893] dark:border-blue-500'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center shrink-0 font-mono tabular-nums ${
                          ev.isPublicHoliday
                            ? 'bg-[#DC143C] text-white'
                            : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <span className="text-sm font-extrabold leading-none">
                          {toNepaliDigits(ev.bsDay)}
                        </span>
                        <span className="text-[9px] font-bold">{ev.bsDay}</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {ev.titleEn}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {ev.titleNp}
                          {ev.isPublicHoliday ? ' · Public Holiday' : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No national public holidays scheduled in {activeMonthMeta.nameEn} {bsYear} (all Saturdays are weekly public holidays in Nepal).
                </p>
              )}
            </div>
          </div>

          {/* Right Panel: Selected Day Inspector + Add Personal Event */}
          <div className="lg:col-span-4 space-y-4">
            {selectedCell && (
              <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-semibold text-[#003893] dark:text-blue-400">
                      {NEPALI_WEEKDAYS[selectedCell.weekday].fullNp} ·{' '}
                      {NEPALI_WEEKDAYS[selectedCell.weekday].fullEn}
                    </p>
                    <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {activeMonthMeta.nameNp} {toNepaliDigits(selectedCell.bsDay)},{' '}
                      {toNepaliDigits(bsYear)}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1">
                      {activeMonthMeta.nameEn} {selectedCell.bsDay}, {bsYear} BS &middot;{' '}
                      {selectedCell.adDate.toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  {selectedCell.hasPublicHoliday && (
                    <span className="text-[11px] font-bold text-[#DC143C] dark:text-rose-400 shrink-0">
                      Holiday
                    </span>
                  )}
                </div>

                {/* Panchanga Summary */}
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Paksha</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {selectedPanchanga.pakshaNp} ({selectedPanchanga.pakshaEn})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">Tithi</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {selectedPanchanga.tithiNp} ({selectedPanchanga.tithiEn})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">AD Date</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {selectedCell.adIso}
                    </span>
                  </div>
                </div>

                {/* Holidays on this date */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Festivals &amp; Holidays
                  </h3>
                  {selectedCell.events.length > 0 ? (
                    <div className="space-y-2">
                      {selectedCell.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="p-3 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/50 space-y-1"
                        >
                          <p className="text-xs font-bold text-[#DC143C] dark:text-rose-300">
                            {ev.titleEn}
                          </p>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {ev.titleNp}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                            {ev.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : selectedCell.isSaturday ? (
                    <p className="text-xs text-[#DC143C] dark:text-rose-400 font-medium">
                      शनिबार (Saturday) — Weekly public holiday in Nepal.
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Regular working day — no public holiday listed.
                    </p>
                  )}
                </div>

                {/* Personal Reminders on this Date */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      My Events ({personalEventsForSelectedDay.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowAddForm((prev) => !prev)}
                      className="text-xs font-bold text-[#003893] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{showAddForm ? 'Close' : 'Add'}</span>
                    </button>
                  </div>

                  {showAddForm && (
                    <form
                      onSubmit={handleSavePersonalEvent}
                      className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5"
                    >
                      <input
                        type="text"
                        required
                        maxLength={140}
                        placeholder="Event title (e.g., Mom's Birthday, Meeting)"
                        value={eventTitle}
                        onChange={(e) => setEventTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={eventCategory}
                          onChange={(e) =>
                            setEventCategory(e.target.value as CalendarEvent['category'])
                          }
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none"
                        >
                          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="time"
                          value={eventTime}
                          onChange={(e) => setEventTime(e.target.value)}
                          className="px-2.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                      <textarea
                        rows={2}
                        maxLength={500}
                        placeholder="Optional notes..."
                        value={eventDesc}
                        onChange={(e) => setEventDesc(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893] resize-none"
                      />
                      <button
                        type="submit"
                        disabled={savingEvent || !eventTitle.trim()}
                        className="w-full min-h-[40px] py-2 rounded-xl bg-[#003893] hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        {savingEvent ? 'Saving...' : 'Save Event to Patro'}
                      </button>
                    </form>
                  )}

                  {personalEventsForSelectedDay.length > 0 ? (
                    <div className="space-y-2">
                      {personalEventsForSelectedDay.map((ev) => (
                        <div
                          key={ev.id}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              {ev.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {CATEGORY_LABELS[ev.category]}
                              {ev.reminderTime ? ` · ${ev.reminderTime}` : ''}
                            </p>
                            {ev.description && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                                {ev.description}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer shrink-0"
                            aria-label="Delete event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    !showAddForm && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No personal events for this date. Tap &ldquo;Add&rdquo; to set a reminder.
                      </p>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: ALL NEPAL HOLIDAYS & FESTIVALS DIRECTORY */}
      {viewMode === 'holidays' && (
        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Nepal Holidays &amp; Festivals · BS {bsYear} ({toNepaliDigits(bsYear)})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete list of public holidays, Dashain, Tihar, Lhosar, Holi, Teej, and national observances.
              </p>
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={holidaySearch}
                onChange={(e) => setHolidaySearch(e.target.value)}
                placeholder="Search Dashain, Tihar, Holi..."
                className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#003893]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Events' },
                { id: 'public_holiday', label: 'Public Holidays Only' },
                { id: 'festival', label: 'Major Festivals' },
                { id: 'cultural', label: 'Cultural & Observances' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setHolidayFilter(f.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  holidayFilter === f.id
                    ? 'bg-[#003893] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {yearHolidays.map((ev) => {
              const ad = bsToAd(bsYear, ev.bsMonth, ev.bsDay);
              const monthMeta = NEPALI_MONTHS[ev.bsMonth - 1];
              return (
                <div
                  key={ev.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-14 py-1.5 rounded-2xl text-center shrink-0 font-mono tabular-nums ${
                        ev.isPublicHoliday
                          ? 'bg-[#DC143C] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span className="block text-[10px] font-bold uppercase opacity-90">
                        {monthMeta.nameEn.slice(0, 3)}
                      </span>
                      <span className="block text-base font-extrabold leading-tight">
                        {toNepaliDigits(ev.bsDay)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {ev.titleEn}
                      </p>
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {ev.titleNp}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {ev.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0 pl-16 sm:pl-0">
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {ad.toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleJumpToDate(bsYear, ev.bsMonth, ev.bsDay)}
                      className="text-xs font-bold text-[#003893] dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      View in Patro &rarr;
                    </button>
                  </div>
                </div>
              );
            })}

            {yearHolidays.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No holidays found matching your filter.
              </div>
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: BS <-> AD DATE CONVERTER */}
      {viewMode === 'converter' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* BS -> AD */}
          <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Bikram Sambat (BS) &rarr; English (AD)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Convert any Nepali Patro date into its exact Gregorian calendar date.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Year (BS)</label>
                <select
                  value={convBsYear}
                  onChange={(e) => setConvBsYear(Number(e.target.value))}
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                >
                  {SUPPORTED_BS_YEARS.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Month</label>
                <select
                  value={convBsMonth}
                  onChange={(e) => setConvBsMonth(Number(e.target.value))}
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                >
                  {NEPALI_MONTHS.map((m) => (
                    <option key={m.number} value={m.number}>{m.nameEn}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Day</label>
                <select
                  value={Math.min(convBsDay, getDaysInBsMonth(convBsYear, convBsMonth))}
                  onChange={(e) => setConvBsDay(Number(e.target.value))}
                  className="w-full min-h-[42px] px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                >
                  {Array.from({ length: getDaysInBsMonth(convBsYear, convBsMonth) }, (_, i) => i + 1).map(
                    (d) => (
                      <option key={d} value={d}>{d}</option>
                    )
                  )}
                </select>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Converted English Date (AD)
              </p>
              <p className="text-xl font-extrabold text-[#003893] dark:text-blue-400 mt-1">
                {convertedAdFromBs.toLocaleDateString(undefined, {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                ISO: {formatAdIso(convertedAdFromBs)}
              </p>
            </div>
          </div>

          {/* AD -> BS */}
          <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                English (AD) &rarr; Bikram Sambat (BS)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Convert any Gregorian date (2023 – 2029) to its Nepali Bikram Sambat date.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Select English Date (AD)
              </label>
              <input
                type="date"
                min="2023-04-14"
                max="2029-04-12"
                value={convAdInput}
                onChange={(e) => setConvAdInput(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-white"
              />
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Converted Nepali Date (BS)
              </p>
              <p className="text-xl font-extrabold text-[#DC143C] dark:text-rose-400 mt-1">
                {NEPALI_MONTHS[convertedBsFromAd.month - 1].nameNp}{' '}
                {toNepaliDigits(convertedBsFromAd.day)}, {toNepaliDigits(convertedBsFromAd.year)}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {NEPALI_MONTHS[convertedBsFromAd.month - 1].nameEn} {convertedBsFromAd.day},{' '}
                {convertedBsFromAd.year} BS &middot; {NEPALI_WEEKDAYS[convertedBsFromAd.weekday].fullNp}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: PERSONAL EVENTS & REMINDERS */}
      {viewMode === 'my_events' && (
        <div className="bg-white dark:bg-[#111624] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                My Personal Patro Events ({personalEvents.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your saved birthdays, reminders, and schedule synced across devices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setViewMode('patro');
                setShowAddForm(true);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#003893] hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Event</span>
            </button>
          </div>

          {personalEvents.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {personalEvents.map((ev) => {
                const m = NEPALI_MONTHS[ev.bsMonth - 1];
                return (
                  <div
                    key={ev.id}
                    className="py-3.5 flex items-start justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {ev.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {m?.nameEn} {ev.bsDay}, {ev.bsYear} BS ({ev.adDate}) &middot;{' '}
                        {CATEGORY_LABELS[ev.category]}
                        {ev.reminderTime ? (
                          <span className="inline-flex items-center gap-1 ml-2">
                            <Clock className="w-3 h-3" /> {ev.reminderTime}
                          </span>
                        ) : null}
                      </p>
                      {ev.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          {ev.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleJumpToDate(ev.bsYear, ev.bsMonth, ev.bsDay)}
                        className="text-xs font-bold text-[#003893] dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteEvent(ev.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                        aria-label="Delete event"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                No personal events added yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select any Nepali date in the Patro to save birthdays, pujas, or meeting reminders.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
