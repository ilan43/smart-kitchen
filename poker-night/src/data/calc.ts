import type { Agorot, Entry, ID, Night, PayStatus, State } from './types';

export interface Line {
  buyins: number;
  total: Agorot;
  paid: Agorot;
  /** what is still owed, never negative */
  owed: Agorot;
  /** paid beyond the total, never negative */
  credit: Agorot;
  status: PayStatus;
}

export interface NightSummary {
  night: Night;
  lines: Map<ID, Line>;
  players: number;
  buyins: number;
  total: Agorot;
  paid: Agorot;
  /** paid money that actually covers buy-ins (excludes credits) */
  collected: Agorot;
  owed: Agorot;
  credit: Agorot;
  counts: Record<PayStatus, number>;
}

export const EMPTY_LINE: Line = { buyins: 0, total: 0, paid: 0, owed: 0, credit: 0, status: 'none' };

export function statusOf(total: Agorot, paid: Agorot): PayStatus {
  if (total === 0 && paid === 0) return 'none';
  if (paid >= total) return 'paid';
  if (paid > 0) return 'partial';
  return 'unpaid';
}

export function lineFrom(entries: Entry[]): Line {
  let buyins = 0, total = 0, paid = 0;
  for (const e of entries) {
    if (e.voided) continue;
    if (e.kind === 'buyin') { buyins++; total += e.amount; }
    else paid += e.amount;
  }
  return {
    buyins, total, paid,
    owed: Math.max(0, total - paid),
    credit: Math.max(0, paid - total),
    status: statusOf(total, paid),
  };
}

/** entries grouped by night → player; memoised per state object */
const indexCache = new WeakMap<State, Map<ID, Map<ID, Entry[]>>>();
export function entryIndex(s: State) {
  let idx = indexCache.get(s);
  if (idx) return idx;
  idx = new Map();
  for (const e of s.entries) {
    let byPlayer = idx.get(e.nightId);
    if (!byPlayer) idx.set(e.nightId, (byPlayer = new Map()));
    const list = byPlayer.get(e.playerId);
    if (list) list.push(e); else byPlayer.set(e.playerId, [e]);
  }
  indexCache.set(s, idx);
  return idx;
}

export function entriesFor(s: State, nightId: ID, playerId: ID): Entry[] {
  return entryIndex(s).get(nightId)?.get(playerId) ?? [];
}

const sumCache = new WeakMap<State, Map<ID, NightSummary>>();
export function summarize(s: State, night: Night): NightSummary {
  let cache = sumCache.get(s);
  if (!cache) sumCache.set(s, (cache = new Map()));
  const hit = cache.get(night.id);
  if (hit && hit.night === night) return hit;

  const byPlayer = entryIndex(s).get(night.id);
  const lines = new Map<ID, Line>();
  const counts: Record<PayStatus, number> = { none: 0, unpaid: 0, partial: 0, paid: 0 };
  let buyins = 0, total = 0, paid = 0, owed = 0, credit = 0;
  const ids = new Set(night.participants);
  byPlayer?.forEach((_, pid) => ids.add(pid));
  for (const pid of ids) {
    const l = lineFrom(byPlayer?.get(pid) ?? []);
    lines.set(pid, l);
    counts[l.status]++;
    buyins += l.buyins; total += l.total; paid += l.paid; owed += l.owed; credit += l.credit;
  }
  const out: NightSummary = {
    night, lines, players: ids.size, buyins, total, paid,
    collected: paid - credit, owed, credit, counts,
  };
  cache.set(night.id, out);
  return out;
}

export interface Lifetime {
  nights: number;
  buyins: number;
  total: Agorot;
  paid: Agorot;
  owed: Agorot;
  lastDate?: string;
  rows: { night: Night; line: Line }[];
}

export function lifetime(s: State, playerId: ID): Lifetime {
  const rows: Lifetime['rows'] = [];
  let buyins = 0, total = 0, paid = 0, owed = 0;
  for (const n of sortedNights(s)) {
    const sum = summarize(s, n);
    const line = sum.lines.get(playerId);
    if (!line) continue;
    rows.push({ night: n, line });
    buyins += line.buyins; total += line.total; paid += line.paid; owed += line.owed;
  }
  return { nights: rows.length, buyins, total, paid, owed, lastDate: rows[0]?.night.date, rows };
}

/** newest first */
export function sortedNights(s: State): Night[] {
  return [...s.nights].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
}

export function activeNight(s: State): Night | undefined {
  return sortedNights(s).find(n => n.status === 'active');
}
