const pad = (n: number) => String(n).padStart(2, '0');

/** local calendar date (never toISOString – that is UTC) */
export function ymd(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** parse YYYY-MM-DD as a local date */
export function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(s: string, days: number): string {
  const d = parseYmd(s);
  d.setDate(d.getDate() + days);
  return ymd(d);
}

const fmtLong = new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });
const fmtMonth = new Intl.DateTimeFormat('he-IL', { month: 'short' });
const fmtTime = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit' });
const fmtStamp = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtWeekday = new Intl.DateTimeFormat('he-IL', { weekday: 'short' });

export const dateLong = (s: string) => fmtLong.format(parseYmd(s));
export const dateShort = (s: string) => fmtShort.format(parseYmd(s));
export const monthShort = (s: string) => fmtMonth.format(parseYmd(s));
export const weekdayShort = (s: string) => fmtWeekday.format(parseYmd(s));
export const dayNum = (s: string) => parseYmd(s).getDate();
export const time = (t: number) => fmtTime.format(new Date(t));
export const stamp = (t: number) => fmtStamp.format(new Date(t));

export function ago(t: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 10) return 'עכשיו';
  if (s < 60) return `לפני ${s} שנ׳`;
  const m = Math.round(s / 60);
  if (m < 60) return m === 1 ? 'לפני דקה' : `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'לפני שעה' : `לפני ${h} שעות`;
  return stamp(t);
}

const HEB_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const dayName = (s: string) => HEB_DAYS[parseYmd(s).getDay()];
