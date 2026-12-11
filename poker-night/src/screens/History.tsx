import { useMemo, useState } from 'preact/hooks';
import type { Night } from '../data/types';
import { sortedNights, summarize, type NightSummary } from '../data/calc';
import { money, pct } from '../data/money';
import { addDays, dateShort, dayNum, monthShort, weekdayShort, ymd } from '../data/dates';
import * as A from '../data/store';
import { Avatar, Empty, Money, Segmented, Skeleton, useSnap } from '../ui/kit';
import { Icon } from '../ui/icons';
import { openNight, openPlayer } from './flows';

type Range = '30' | '90' | 'all' | 'custom';

export function History() {
  const { s, role, preview } = useSnap();
  const admin = role === 'admin';
  const [range, setRange] = useState<Range>('all');
  const [from, setFrom] = useState(addDays(ymd(), -60));
  const [to, setTo] = useState(ymd());
  const [q, setQ] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [view, setView] = useState<'nights' | 'players'>('nights');
  const nights = useMemo(() => sortedNights(s), [s]);

  if (!admin && !s.settings.viewer.history) {
    return <div class="screen"><Empty art="card" title="ההיסטוריה מוסתרת" text="המנהל בחר שלא להציג היסטוריה בקישור הצפייה." /></div>;
  }
  if (preview === 'loading') return <div class="screen"><Skeleton rows={3} /></div>;
  const showMoney = admin || s.settings.viewer.amounts;
  const showOthers = admin || s.settings.viewer.everyone;

  const lo = range === '30' ? addDays(ymd(), -30) : range === '90' ? addDays(ymd(), -90) : range === 'custom' ? from : '0000';
  const hi = range === 'custom' ? to : '9999';
  const term = q.trim();

  const filtered = (preview === 'empty' ? [] : nights).map(n => ({ n, sum: summarize(s, n) })).filter(({ n, sum }) => {
    if (n.date < lo || n.date > hi) return false;
    if (openOnly && sum.owed === 0) return false;
    if (!term) return true;
    if (n.name.includes(term)) return true;
    return [...sum.lines.keys()].some(id => A.playerById(id)?.name.includes(term));
  });

  const agg = filtered.reduce((a, { sum }) => ({
    nights: a.nights + 1, buyins: a.buyins + sum.buyins, total: a.total + sum.total, collected: a.collected + sum.collected, owed: a.owed + sum.owed,
  }), { nights: 0, buyins: 0, total: 0, collected: 0, owed: 0 });

  return (
    <div class="screen">
      <header class="page-head">
        <div>
          <h1>היסטוריה</h1>
          <p class="lead">{agg.nights ? `${agg.nights} ערבים · ${agg.buyins} כניסות${showMoney ? ` · ${money(agg.total)} נרשמו` : ''}` : 'כל הערבים שנסגרו נשמרים כאן, כל אחד בנפרד.'}</p>
        </div>
      </header>

      <div class="filters">
        <div class="search grow"><Icon name="search" size={18} />
          <input type="search" aria-label="חיפוש ערב או שחקן" placeholder="חיפוש ערב או שחקן" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
        </div>
        <Segmented label="טווח תאריכים" value={range} onChange={setRange} size="sm" options={[
          { v: '30', label: '30 יום' }, { v: '90', label: '3 חודשים' }, { v: 'all', label: 'הכל' }, { v: 'custom', label: 'טווח' },
        ]} />
        {range === 'custom' && (
          <div class="daterange">
            <label>מ־<input class="txt" type="date" value={from} max={to} onInput={e => setFrom((e.target as HTMLInputElement).value || from)} /></label>
            <label>עד<input class="txt" type="date" value={to} min={from} onInput={e => setTo((e.target as HTMLInputElement).value || to)} /></label>
          </div>
        )}
        {showMoney && (
          <button type="button" class={`qchip${openOnly ? ' on' : ''}`} aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>
            <Icon name="alert" size={16} /> רק עם יתרה פתוחה
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <Empty art="search" title="לא נמצאו ערבים" text="נסו טווח תאריכים רחב יותר או חיפוש אחר.">
          <button class="btn ghost" onClick={() => { setRange('all'); setQ(''); setOpenOnly(false); }}>איפוס סינון</button>
        </Empty>
      ) : (
        <>
          {showMoney && (
            <section class="panel chart-panel" aria-labelledby="ch-t">
              <div class="chart-head">
                <div>
                  <h2 id="ch-t">{agg.owed ? `נגבו ${Math.round(pct(agg.collected, agg.total) * 100)}% — ${money(agg.owed)} עדיין פתוחים` : 'כל הכניסות בטווח נגבו במלואן'}</h2>
                  <p class="muted">סכום הכניסות בכל ערב, ומה מתוכו שולם</p>
                </div>
                <ul class="legend" aria-label="מקרא">
                  <li><i class="sw paid" />שולם</li>
                  <li><i class="sw owed" />יתרה פתוחה</li>
                </ul>
              </div>
              <Bars items={[...filtered].reverse().slice(-14)} />
            </section>
          )}

          <div class="sec-bar">
            <h2>{view === 'nights' ? 'ערבים' : 'לפי שחקן'}</h2>
            {showOthers && <Segmented label="תצוגה" value={view} onChange={setView} size="sm" options={[{ v: 'nights', label: 'ערבים' }, { v: 'players', label: 'לפי שחקן' }]} />}
          </div>

          {view === 'nights' || !showOthers ? (
            <ul class="nights">
              {filtered.map(({ n, sum }, i) => <NightRow key={n.id} n={n} sum={sum} showMoney={showMoney} i={i} />)}
            </ul>
          ) : (
            <ByPlayer items={filtered} showMoney={showMoney} />
          )}
        </>
      )}
    </div>
  );
}

function NightRow({ n, sum, showMoney, i }: { n: Night; sum: NightSummary; showMoney: boolean; i: number }) {
  const full = sum.owed === 0;
  return (
    <li style={{ '--i': i } as any}>
      <button class="night-row" onClick={() => openNight(n.id)}>
        <span class="date-chip"><b>{dayNum(n.date)}</b><small>{monthShort(n.date)}</small></span>
        <span class="nr-main">
          <b>{n.name}{n.status === 'active' && <em class="tag live-tag">פעיל</em>}</b>
          <small>{weekdayShort(n.date)} · {sum.players} שחקנים · {sum.buyins} כניסות</small>
        </span>
        {showMoney && <span class="nr-total"><Money a={sum.total} /><small>סה״כ</small></span>}
        {showMoney && (
          <span class={`nr-state ${full ? 'ok' : 'open'}`}>
            {full ? <><Icon name="check" size={16} /> נגבה</> : <><Money a={sum.owed} /> פתוח</>}
          </span>
        )}
        <Icon name="chevron" class="chev" />
      </button>
    </li>
  );
}

/* Stacked columns: paid (gold) + still open (rose, hatched). HTML bars, one axis. */
function Bars({ items }: { items: { n: Night; sum: NightSummary }[] }) {
  const max = Math.max(...items.map(x => x.sum.total), 1);
  const nice = niceMax(max);
  const latest = items[items.length - 1]?.n.id;
  return (
    <div class="bars" dir="ltr">
      <div class="grid" aria-hidden="true">
        {[1, 0.5, 0].map(k => <div key={k} class="gl" style={{ bottom: `${k * 100}%` }}><span>{money(nice * k)}</span></div>)}
      </div>
      <div class="cols" role="list">
        {items.map(({ n, sum }) => {
          const paidH = (sum.collected / nice) * 100;
          const owedH = (sum.owed / nice) * 100;
          const isMax = sum.total === max;
          return (
            <div class="col" role="listitem" key={n.id}>
              <button class="col-hit" aria-label={`${n.name}, ${dateShort(n.date)}: סה״כ ${money(sum.total)}, שולם ${money(sum.collected)}, פתוח ${money(sum.owed)}`}
                onClick={() => openNight(n.id)}>
                <span class="stackbar" style={{ height: `${paidH + owedH}%` }}>
                  {sum.owed > 0 && <span class="bseg owed" style={{ flexGrow: sum.owed }} />}
                  {sum.collected > 0 && <span class="bseg paid" style={{ flexGrow: sum.collected }} />}
                  {(isMax || n.id === latest) && <span class="vlabel">{money(sum.total)}</span>}
                </span>
                <span class="tip" dir="rtl" aria-hidden="true">
                  <b>{n.name}</b><span>{dateShort(n.date)}</span>
                  <span><i class="sw paid" />שולם {money(sum.collected)}</span>
                  {sum.owed > 0 && <span><i class="sw owed" />פתוח {money(sum.owed)}</span>}
                </span>
              </button>
              <span class="xlab">{dateShort(n.date).slice(0, -3)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function niceMax(v: number) {
  const step = [5000, 10000, 20000, 25000, 50000, 100000, 200000, 500000].find(s => v / s <= 4) ?? 1000000;
  return Math.ceil(v / step) * step;
}

function ByPlayer({ items, showMoney }: { items: { n: Night; sum: NightSummary }[]; showMoney: boolean }) {
  const map = new Map<string, { nights: number; buyins: number; total: number; owed: number }>();
  for (const { sum } of items) {
    for (const [pid, l] of sum.lines) {
      if (l.status === 'none') continue;
      const r = map.get(pid) ?? { nights: 0, buyins: 0, total: 0, owed: 0 };
      r.nights++; r.buyins += l.buyins; r.total += l.total; r.owed += l.owed;
      map.set(pid, r);
    }
  }
  const rows = [...map].map(([pid, r]) => ({ p: A.playerById(pid)!, ...r })).filter(r => r.p).sort((a, b) => b.buyins - a.buyins || b.total - a.total);
  const top = Math.max(...rows.map(r => r.buyins), 1);
  return (
    <ul class="byp">
      {rows.map(r => (
        <li key={r.p.id}>
          <button onClick={() => openPlayer(r.p.id)}>
            <Avatar p={r.p} size={36} />
            <span class="bp-main">
              <span class="bp-top"><b>{r.p.name}</b><small>{r.nights} ערבים · {r.buyins} כניסות</small></span>
              <span class="hbar"><i style={{ width: `${(r.buyins / top) * 100}%` }} /></span>
            </span>
            {showMoney && <span class="bp-money"><Money a={r.total} />{r.owed > 0 && <small class="owed">פתוח {money(r.owed)}</small>}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
