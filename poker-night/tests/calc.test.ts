import { describe, expect, it } from 'vitest';
import { lineFrom, statusOf, summarize, lifetime, activeNight } from '../src/data/calc';
import { money, parseMoney, ILS } from '../src/data/money';
import { demoState } from '../src/data/demo';
import type { Entry, State } from '../src/data/types';

const e = (kind: Entry['kind'], amount: number, extra: Partial<Entry> = {}): Entry =>
  ({ id: Math.random().toString(36), nightId: 'n', playerId: 'p', kind, amount, at: 0, ...extra });

describe('money', () => {
  it('formats whole and fractional shekels', () => {
    expect(money(5000)).toBe('₪50');
    expect(money(125000)).toBe('₪1,250');
    expect(money(1250)).toBe('₪12.50');
    expect(money(-3000)).toBe('−₪30');
    expect(money(3000, true)).toBe('+₪30');
  });
  it('parses user input to integer agorot', () => {
    expect(parseMoney('50')).toBe(5000);
    expect(parseMoney('37.5')).toBe(3750);
    expect(parseMoney('1,200')).toBe(120000);
    expect(parseMoney('₪ 80')).toBe(8000);
    expect(parseMoney('0.1')).toBe(10);
    expect(parseMoney('abc')).toBeNull();
    expect(parseMoney('1.234')).toBeNull();
    expect(parseMoney('')).toBeNull();
  });
  it('never drifts on repeated cents', () => {
    const lines = Array.from({ length: 10 }, () => e('payment', parseMoney('0.1')!));
    expect(lineFrom([e('buyin', ILS(1)), ...lines]).status).toBe('paid');
  });
});

describe('player line', () => {
  it('status by payment', () => {
    expect(statusOf(0, 0)).toBe('none');
    expect(statusOf(5000, 0)).toBe('unpaid');
    expect(statusOf(10000, 5000)).toBe('partial');
    expect(statusOf(10000, 10000)).toBe('paid');
    expect(statusOf(10000, 12000)).toBe('paid');
  });
  it('sums buy-ins and payments, ignores voided entries', () => {
    const l = lineFrom([e('buyin', 5000), e('buyin', 5000), e('buyin', 5000, { voided: { at: 1, reason: 'x' } }), e('payment', 3000)]);
    expect(l).toEqual({ buyins: 2, total: 10000, paid: 3000, owed: 7000, credit: 0, status: 'partial' });
  });
  it('tracks credit when overpaid', () => {
    const l = lineFrom([e('buyin', 5000), e('payment', 8000)]);
    expect(l.owed).toBe(0);
    expect(l.credit).toBe(3000);
    expect(l.status).toBe('paid');
  });
});

describe('night summary', () => {
  const s: State = demoState(new Date(2026, 11, 11, 23, 0).getTime());
  const tonight = activeNight(s)!;
  it('demo tonight matches the planned mix', () => {
    const sum = summarize(s, tonight);
    expect(sum.players).toBe(8);
    expect(sum.buyins).toBe(16);
    expect(sum.total).toBe(ILS(800));
    expect(sum.paid).toBe(ILS(450));
    expect(sum.owed).toBe(ILS(350));
    expect(sum.counts).toEqual({ none: 0, unpaid: 3, partial: 2, paid: 3 });
  });
  it('collected + owed = total when nobody overpaid, for every night', () => {
    for (const n of s.nights) {
      const sum = summarize(s, n);
      expect(sum.collected + sum.owed).toBe(sum.total);
      const lineTotal = [...sum.lines.values()].reduce((a, l) => a + l.total, 0);
      expect(lineTotal).toBe(sum.total);
    }
  });
  it('credit is excluded from collected', () => {
    const t: State = { ...s, entries: [...s.entries, { ...e('payment', ILS(70)), nightId: tonight.id, playerId: tonight.participants[0] }] };
    const sum = summarize(t, tonight);
    expect(sum.credit).toBe(ILS(70));
    expect(sum.paid).toBe(ILS(520));
    expect(sum.collected).toBe(ILS(450));
    expect(sum.owed).toBe(ILS(350));
  });
  it('lifetime totals equal the sum of nights', () => {
    for (const p of s.players) {
      const lt = lifetime(s, p.id);
      expect(lt.total).toBe(lt.rows.reduce((a, r) => a + r.line.total, 0));
      expect(lt.owed).toBe(lt.rows.reduce((a, r) => a + r.line.owed, 0));
    }
  });
  it('every amount in the data is an integer number of agorot', () => {
    expect(s.entries.every(x => Number.isInteger(x.amount) && x.amount > 0)).toBe(true);
  });
});
