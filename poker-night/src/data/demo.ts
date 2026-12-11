import type { Entry, Night, PayMethod, Player, State } from './types';
import { ILS } from './money';
import { addDays, parseYmd, ymd } from './dates';

/** Fictional demo data only. Every name here is invented. */
const PEOPLE: [string, string][] = [
  ['אבי ברקוביץ', 'הבנקאי'],
  ['נועה שגיא', ''],
  ['דניאל אורן', 'הפרופסור'],
  ['מיכל רז', ''],
  ['יונתן אלמוג', 'ג׳וני'],
  ['שירה גולן', ''],
  ['עידו מזרחי', 'הבלופר'],
  ['תמר חן', ''],
  ['גיל פרץ', 'המארח'],
  ['עומר נחום', ''],
  ['יעל קרמר', ''],
  ['רוני דהן', ''],
  ['בועז טל', ''],
];

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let n = 0;
const uid = (p: string) => `${p}${(++n).toString(36)}`;

export function demoState(now = Date.now()): State {
  n = 0;
  const r = rng(20261211);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const today = ymd(new Date(now));
  const created = now - 1000 * 60 * 60 * 24 * 120;

  const players: Player[] = PEOPLE.map(([name, nickname], i) => ({
    id: `p${i + 1}`, name, nickname, color: i % 8, archived: i === 12, createdAt: created + i * 1000,
  }));
  const P = (i: number) => players[i].id;

  const nights: Night[] = [];
  const entries: Entry[] = [];
  const methods: PayMethod[] = ['bit', 'bit', 'paybox', 'cash', 'bit', 'transfer'];

  // ---- history: closed nights, most recent first offset in days
  const offsets = [8, 15, 22, 36, 43, 57, 64, 78, 92, 106];
  const names = ['ערב חמישי', 'טורניר סוף החודש', 'ערב חמישי', 'הערב של נועה', 'ערב חמישי', 'ערב חמישי', 'משחק קאש', 'ערב חמישי', 'ערב פתיחת העונה', 'ערב חמישי'];
  offsets.forEach((off, k) => {
    const date = addDays(today, -off);
    const start = parseYmd(date).getTime() + 20.5 * 3600e3;
    const buyIn = names[k] === 'טורניר סוף החודש' ? ILS(100) : ILS(50);
    const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, ...(off > 60 ? [12] : [])].filter(i => !(off < 60 && i === 12));
    const count = 6 + Math.floor(r() * 4);
    const seats = pool.sort(() => r() - 0.5).slice(0, count).sort((a, b) => a - b);
    const night: Night = {
      id: uid('n'), name: names[k], date, buyIn, status: 'closed',
      participants: seats.map(P), createdAt: start - 600e3, closedAt: start + 5 * 3600e3,
    };
    nights.push(night);
    seats.forEach((i, j) => {
      const b = 1 + Math.floor(r() * r() * 4);
      let t = start + j * 90e3;
      for (let x = 0; x < b; x++) {
        entries.push({ id: uid('e'), nightId: night.id, playerId: P(i), kind: 'buyin', amount: buyIn, at: (t += 25 * 60e3 * (x + r())) });
      }
      const total = b * buyIn;
      // recent nights keep a few open balances; older nights are settled
      const roll = r();
      const paid = off <= 22 && roll < 0.22 ? (roll < 0.1 ? 0 : Math.round(total / 2 / 1000) * 1000) : total;
      if (paid > 0) {
        entries.push({ id: uid('e'), nightId: night.id, playerId: P(i), kind: 'payment', amount: paid, at: start + 4.5 * 3600e3 + j * 60e3, method: pick(methods) });
      }
    });
  });

  // a corrected payment, to show the audit trail
  const corrNight = nights[1];
  const corrPlayer = corrNight.participants[0];
  const wrong: Entry = {
    id: uid('e'), nightId: corrNight.id, playerId: corrPlayer, kind: 'payment', amount: ILS(500), at: corrNight.closedAt! - 30 * 60e3,
    method: 'bit', voided: { at: corrNight.closedAt! - 28 * 60e3, reason: 'הוקלד ₪500 במקום ₪50' },
  };
  entries.push(wrong);

  // ---- tonight: active night
  const start = now - 150 * 60e3;
  const tonight: Night = {
    id: uid('n'), name: 'ערב שישי אצל גיל', date: today, buyIn: ILS(50), status: 'active',
    participants: [0, 1, 2, 3, 4, 5, 6, 7].map(P), createdAt: start - 15 * 60e3,
  };
  nights.push(tonight);
  const plan: [number, number, number, PayMethod?][] = [
    // [player, buy-ins, paid ₪, method]
    [0, 3, 150, 'bit'], [1, 1, 50, 'paybox'], [2, 2, 50, 'bit'], [3, 2, 0],
    [4, 4, 100, 'cash'], [5, 1, 0], [6, 2, 100, 'bit'], [7, 1, 0],
  ];
  plan.forEach(([i, b, paid, m], j) => {
    for (let x = 0; x < b; x++) {
      entries.push({ id: uid('e'), nightId: tonight.id, playerId: P(i), kind: 'buyin', amount: tonight.buyIn, at: start + j * 70e3 + x * 32 * 60e3 });
    }
    if (paid) entries.push({ id: uid('e'), nightId: tonight.id, playerId: P(i), kind: 'payment', amount: ILS(paid), at: start + 40 * 60e3 + j * 5 * 60e3, method: m });
  });

  return {
    v: 1, mode: 'demo', rev: 1, savedAt: now,
    settings: {
      groupName: 'החבורה של שישי',
      defaultBuyIn: ILS(50),
      payment: { provider: 'bit', url: 'https://example.com/demo-payment-group', label: 'קבוצת התשלום של החבורה' },
      adminPin: '1234',
      viewToken: token(r),
      viewer: { amounts: true, everyone: true, history: true },
    },
    players, nights, entries,
    audit: [
      { id: uid('a'), at: wrong.voided!.at, actor: 'admin', type: 'void', nightId: corrNight.id, playerId: corrPlayer, text: 'בוטל תשלום ₪500 — הוקלד ₪500 במקום ₪50' },
      { id: uid('a'), at: start - 15 * 60e3, actor: 'admin', type: 'night', nightId: tonight.id, text: 'נפתח ערב חדש: ערב שישי אצל גיל' },
      { id: uid('a'), at: now - 1000, actor: 'admin', type: 'system', text: 'נטענו נתוני דמו פיקטיביים' },
    ],
  };
}

export function token(r: () => number = Math.random): string {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += abc[Math.floor(r() * abc.length)];
  return s;
}
