import type { CategoryFeedItem, EventFeedItem } from '../api/types';

export type TimelineFilter = 'all' | 'today' | 'tomorrow' | 'this_week' | 'upcoming' | 'date';
export type PricingFilter = 'ALL' | 'FREE' | 'PAID';

export const isPaidEvent = (
  e: { pricing_type?: string | null; price_amount?: number | string | null } | null | undefined,
): boolean => {
  if (!e) return false;
  const numPrice = typeof e.price_amount === 'number' ? e.price_amount : Number(e.price_amount);
  if (!Number.isNaN(numPrice) && numPrice > 0) return true;
  if (typeof e.pricing_type === 'string' && e.pricing_type.toUpperCase() === 'PAID') return true;
  return false;
};

const IST_OFFSET_MS = 330 * 60 * 1000;

const toISTDate = (input?: string | Date | number | null): Date | null => {
  if (!input) return null;
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const [y, m, d] = input.trim().split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
  }
  const date = typeof input === 'string' || typeof input === 'number' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return null;
  return new Date(date.getTime() + IST_OFFSET_MS);
};

export const localDate = (input?: string | Date | number | null): string => {
  const ist = toISTDate(input);
  if (!ist) return '';
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const toLocalDateString = localDate;

export const formatDisplayDate = (dateStr: string): string => {
  if (!dateStr) return 'By Date';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'By Date';
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const isEventOnDate = (
  startInput?: string | Date | number | null,
  endInput?: string | Date | number | null,
  targetDateStr?: string | null,
): boolean => {
  if (!startInput || !targetDateStr) return false;
  const startStr = localDate(startInput);
  if (!startStr) return false;
  const endStr = endInput ? localDate(endInput) : startStr;
  return startStr === targetDateStr || (targetDateStr >= startStr && targetDateStr <= endStr);
};

export const isEventToday = (
  startInput?: string | Date | number | null,
  endInput?: string | Date | number | null,
  now = new Date(),
): boolean => isEventOnDate(startInput, endInput, localDate(now));

export const isEventTomorrow = (
  startInput?: string | Date | number | null,
  endInput?: string | Date | number | null,
  now = new Date(),
): boolean => {
  const istNow = toISTDate(now);
  if (!istNow) return false;
  const tomorrowMs = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() + 1) - IST_OFFSET_MS;
  return isEventOnDate(startInput, endInput, localDate(tomorrowMs));
};

export const isEventThisWeek = (
  startInput?: string | Date | number | null,
  endInput?: string | Date | number | null,
  now = new Date(),
): boolean => {
  if (!startInput) return false;
  const start = new Date(startInput);
  if (Number.isNaN(start.getTime())) return false;
  const end = endInput ? new Date(endInput) : start;
  const istNow = toISTDate(now);
  if (!istNow) return false;
  const startOfWeek = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate(), 0, 0, 0, 0) - IST_OFFSET_MS);
  const day = istNow.getUTCDay();
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  const endOfWeek = new Date(
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() + daysUntilSunday, 23, 59, 59, 999) - IST_OFFSET_MS,
  );
  return start <= endOfWeek && end >= startOfWeek;
};

export const isEventThisWeekend = (
  startInput?: string | Date | number | null,
  endInput?: string | Date | number | null,
  now = new Date(),
): boolean => {
  if (!startInput) return false;
  const start = new Date(startInput);
  if (Number.isNaN(start.getTime())) return false;
  const end = endInput ? new Date(endInput) : start;
  const istNow = toISTDate(now);
  if (!istNow) return false;
  const day = istNow.getUTCDay();
  const daysUntilSat = day === 6 ? 0 : day === 0 ? -1 : 6 - day;
  const startOfSat = new Date(Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() + daysUntilSat, 0, 0, 0, 0) - IST_OFFSET_MS);
  const endOfSun = new Date(startOfSat.getTime() + 2 * 24 * 60 * 60 * 1000 - 1);
  return start <= endOfSun && end >= startOfSat;
};

export const isEventFinished = (
  event?: { start_at?: string | Date | number | null; end_at?: string | Date | number | null } | null,
  now = new Date(),
): boolean => {
  if (!event || !event.start_at) return false;

  const nowMs = now.getTime();

  if (event.end_at) {
    if (typeof event.end_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.end_at.trim())) {
      const parts = event.end_at.trim().split('-');
      const endOfDayMs = Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 23, 59, 59, 999) - IST_OFFSET_MS;
      return endOfDayMs < nowMs;
    }
    const end = typeof event.end_at === 'string' || typeof event.end_at === 'number'
      ? new Date(event.end_at)
      : event.end_at;
    if (!Number.isNaN(end.getTime())) {
      return end.getTime() < nowMs;
    }
  }

  if (typeof event.start_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.start_at.trim())) {
    const parts = event.start_at.trim().split('-');
    const endOfDayMs = Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 23, 59, 59, 999) - IST_OFFSET_MS;
    return endOfDayMs < nowMs;
  }

  const start = typeof event.start_at === 'string' || typeof event.start_at === 'number'
    ? new Date(event.start_at)
    : event.start_at;
  if (!Number.isNaN(start.getTime())) {
    return start.getTime() < nowMs;
  }

  return false;
};

export const matchesScheduleFilter = (
  event: { start_at: string; end_at?: string | null },
  filterType: string = 'all',
  customTargetDate?: string | null,
  now = new Date(),
): boolean => {
  if (!event || !event.start_at) return false;
  if (customTargetDate) {
    return isEventOnDate(event.start_at, event.end_at, customTargetDate) && !isEventFinished(event, now);
  }
  switch (filterType.toLowerCase()) {
    case 'all':
      return !isEventFinished(event, now);
    case 'today':
      return isEventToday(event.start_at, event.end_at, now) && !isEventFinished(event, now);
    case 'tomorrow':
      return isEventTomorrow(event.start_at, event.end_at, now);
    case 'this_week':
      return isEventThisWeek(event.start_at, event.end_at, now) && !isEventFinished(event, now);
    case 'weekend':
      return isEventThisWeekend(event.start_at, event.end_at, now) && !isEventFinished(event, now);
    case 'upcoming': {
      return !isEventFinished(event, now);
    }
    case 'date':
      return !isEventFinished(event, now);
    default:
      return !isEventFinished(event, now);
  }
};

export const eventMatchesTimeline = (
  event: EventFeedItem,
  timeline: TimelineFilter,
  date: string,
  now = new Date(),
): boolean => matchesScheduleFilter(event, timeline, date || null, now);

export const sortUpcoming = (events: EventFeedItem[]): EventFeedItem[] =>
  [...events].sort((a, b) => {
    const timeDelta = new Date(a.start_at).getTime() - new Date(b.start_at).getTime();
    return timeDelta || a.id.localeCompare(b.id);
  });

export const formatEventDateRange = (startValue: string, endValue?: string | null): string => {
  const start = toISTDate(startValue);
  if (!start) return '';
  const format = (value: Date) => `${String(value.getUTCDate()).padStart(2, '0')}/${String(value.getUTCMonth() + 1).padStart(2, '0')}/${value.getUTCFullYear()}`;
  if (!endValue) return format(start);
  const end = toISTDate(endValue);
  if (!end) return format(start);
  return start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth() && start.getUTCDate() === end.getUTCDate()
    ? format(start)
    : `${format(start)} – ${format(end)}`;
};

/**
 * Formats a timestamp into a premium 12-hour format with exactly 4 digits: 'hh:mm AM/PM'
 * (e.g., '03:00 PM', '09:05 AM', '12:00 PM', '12:00 AM').
 */
export const formatEventTime = (dateInput?: string | Date | number | null): string => {
  const d = toISTDate(dateInput);
  if (!d) return '';
  let hours = d.getUTCHours();
  const minutes = d.getUTCMinutes();
  const period = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const hourStr = String(hours).padStart(2, '0');
  const minuteStr = String(minutes).padStart(2, '0');
  return `${hourStr}:${minuteStr} ${period}`;
};

/**
 * Formats start and optional end time into premium 12-hour format:
 * '03:00 PM' or '03:00 PM – 05:30 PM'
 */
export const formatEventTimeRange = (
  startInput?: string | Date | number | null,
  endInput?: string | Date | number | null,
): string => {
  if (!startInput) return '';
  const startStr = formatEventTime(startInput);
  if (!startStr) return '';
  if (!endInput) return startStr;
  const endStr = formatEventTime(endInput);
  if (!endStr || endStr === startStr) return startStr;
  return `${startStr} – ${endStr}`;
};

export const normalizeCategories = (value: unknown): CategoryFeedItem[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): CategoryFeedItem[] => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.name !== 'string') return [];
    const subcategories = Array.isArray(record.subcategories)
      ? record.subcategories.flatMap((sub) => {
        if (!sub || typeof sub !== 'object') return [];
        const child = sub as Record<string, unknown>;
        return typeof child.id === 'string' && typeof child.name === 'string' && typeof child.key === 'string'
          ? [{ id: child.id, key: child.key, name: child.name, category_id: typeof child.category_id === 'string' ? child.category_id : undefined }]
          : [];
      })
      : [];
    return [{ id: record.id, key: typeof record.key === 'string' ? record.key : record.id, name: record.name, subcategories }];
  });
};

export const rankEventNames = (events: EventFeedItem[], query: string): EventFeedItem[] => {
  const normalized = query.trim().toLocaleLowerCase();
  if (normalized.length < 2) return [];
  return events
    .map((event, index) => {
      const name = event.name.toLocaleLowerCase();
      const score = name.startsWith(normalized) ? 2 : name.includes(normalized) ? 1 : 0;
      return { event, score, index };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || new Date(a.event.start_at).getTime() - new Date(b.event.start_at).getTime() || a.index - b.index)
    .map((entry) => entry.event);
};
