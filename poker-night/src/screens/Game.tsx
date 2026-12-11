import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { Night, Player } from '../data/types';
import * as A from '../data/store';
import { activeNight, lifetime, sortedNights, summarize, type Line, type NightSummary } from '../data/calc';
import { money, pct } from '../data/money';
import { dateLong, dateShort } from '../data/dates';
import { Avatar, ChipStack, Empty, Money, Num, Segmented, Skeleton, StatusPill, once, useSnap } from '../ui/kit';
import { Icon } from '../ui/icons';
import { buzz, toast } from '../ui/toast';
import { openAddPlayers, openClose, openNewNight, openPay, openPlayer, openPlayerNight, openShare } from './flows';

type Filter = 'all' | 'unpaid' | 'partial' | 'paid';

export function Game() {
  const { s, role, preview } = useSnap();
  if (preview === 'loading') return <Skeleton />;
  const night = preview === 'empty' ? undefined : activeNight(s);
  if (!night) return <NoNight />;
  return <Live night={night} admin={role === 'admin'} />;
}

function Live({ night, admin }: { night: Night; admin: boolean }) {
  const { s } = useSnap();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<'owed' | 'name' | 'buyins'>('owed');
  const sum = summarize(s, night);
  const v = s.settings.viewer;
  const showMoney = admin || v.amounts;
  const showPlayers = admin || v.everyone;

  const players = [...sum.lines]
    .map(([id, line]) => ({ p: A.playerById(id)!, line }))
    .filter(x => x.p);
  const counts = { all: players.length, unpaid: sum.counts.unpaid + sum.counts.none, partial: sum.counts.partial, paid: sum.counts.paid };
  const list = players
    .filter(x => filter === 'all' || (filter === 'unpaid' ? x.line.status === 'unpaid' || x.line.status === 'none' : x.line.status === filter))
    .sort((a, b) => sort === 'name' ? a.p.name.localeCompare(b.p.name, 'he')
      : sort === 'buyins' ? b.line.buyins - a.line.buyins
      : b.line.owed - a.line.owed || a.p.name.localeCompare(b.p.name, 'he'));

  return (
    <div class="screen game">
      <section class="hero felt" aria-label="סיכום הערב">
        <div class="hero-in">
          <div class="hero-head">
            <p class="group">{s.settings.groupName}</p>
            <h1>{night.name}</h1>
            <p class="meta">
              <span class="live active"><i />ערב פעיל</span>
              <span><Icon name="calendar" size={16} /> {dateLong(night.date)}</span>
            </p>
            <Kpis sum={sum} night={night} showMoney={showMoney} />
          </div>
          <TableViz sum={sum} night={night} admin={admin} showMoney={showMoney} showPlayers={showPlayers} />
        </div>
      </section>

      <PayLink admin={admin} owed={sum.owed} />

      {showPlayers ? (
        <section class="players-sec" aria-labelledby="ph">
          <div class="sec-bar">
            <h2 id="ph">השחקנים הערב</h2>
            <div class="sec-tools">
              <Segmented label="סינון לפי סטטוס" value={filter} onChange={setFilter} size="sm" options={[
                { v: 'all', label: `הכל ${counts.all}` }, { v: 'unpaid', label: `טרם ${counts.unpaid}` },
                { v: 'partial', label: `חלקי ${counts.partial}` }, { v: 'paid', label: `שולם ${counts.paid}` },
              ]} />
              <label class="sort"><Icon name="sort" size={18} /><span class="sr">מיון</span>
                <select value={sort} onChange={e => setSort((e.target as HTMLSelectElement).value as typeof sort)}>
                  <option value="owed">לפי יתרה</option><option value="name">לפי שם</option><option value="buyins">לפי כניסות</option>
                </select>
              </label>
            </div>
          </div>
          {list.length === 0 ? (
            <Empty art="card" title={filter === 'all' ? 'עדיין אין שחקנים בערב' : 'אין שחקנים בסטטוס הזה'}
              text={filter === 'all' ? 'הוסיפו שחקנים מהמאגר כדי להתחיל לרשום כניסות.' : 'נסו סינון אחר.'}>
              {admin && filter === 'all' && <button class="btn gold" onClick={() => openAddPlayers(night.id)}><Icon name="plus" /> הוספת שחקנים</button>}
              {filter !== 'all' && <button class="btn ghost" onClick={() => setFilter('all')}>הצג הכל</button>}
            </Empty>
          ) : (
            <div class="cards">
              {list.map(({ p, line }, i) => (
                <PlayerCard key={p.id} p={p} line={line} night={night} admin={admin} showMoney={showMoney} i={i} />
              ))}
            </div>
          )}
        </section>
      ) : (
        <p class="note info wide"><Icon name="eye" size={18} /> המנהל בחר להציג לשחקנים רק את הסיכום הכללי.</p>
      )}

      {admin && (
        <div class="night-acts">
          <button class="btn ghost" onClick={() => openAddPlayers(night.id)}><Icon name="plus" /> הוספת שחקנים לערב</button>
          <button class="btn ghost" onClick={() => openShare(night.id)}><Icon name="share" /> שיתוף סיכום</button>
          <button class="btn ghost" onClick={() => openClose(night.id)}><Icon name="flag" /> סגירת הערב</button>
        </div>
      )}
    </div>
  );
}

function Kpis({ sum, night, showMoney }: { sum: NightSummary; night: Night; showMoney: boolean }) {
  const paidPlayers = sum.counts.paid;
  const owing = sum.counts.unpaid + sum.counts.partial;
  return (
    <dl class="kpis">
      <div><dt>שחקנים</dt><dd><Num n={sum.players} tick /></dd><small>{paidPlayers} סגרו חשבון</small></div>
      <div><dt>כניסות</dt><dd><Num n={sum.buyins} tick /></dd><small>{showMoney ? `${money(night.buyIn)} לכניסה` : 'סה״כ הערב'}</small></div>
      {showMoney && <div><dt>שולם</dt><dd><Money a={sum.collected} tick /></dd><small>{Math.round(pct(sum.collected, sum.total) * 100)}% מהסכום</small></div>}
      {showMoney && <div class={sum.owed ? 'hl' : 'ok'}><dt><span class="long">יתרה לתשלום</span><span class="short">יתרה</span></dt><dd><Money a={sum.owed} tick /></dd><small>{owing ? `${owing} שחקנים` : 'הכל שולם'}</small></div>}
    </dl>
  );
}

/* The felt table: pot in the centre, every participant seated on the rail. */
function TableViz({ sum, night, admin, showMoney, showPlayers }: { sum: NightSummary; night: Night; admin: boolean; showMoney: boolean; showPlayers: boolean }) {
  const seats = night.participants.map(id => ({ p: A.playerById(id), l: sum.lines.get(id) })).filter(x => x.p) as { p: Player; l: Line }[];
  const max = 12;
  const shown = seats.slice(0, max);
  const n = Math.max(shown.length, 6);
  const collected = pct(sum.collected, sum.total);
  return (
    <div class="table-viz">
      <svg class="tv-svg" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <radialGradient id="tv-felt" cx="50%" cy="42%" r="62%">
            <stop offset="0" stop-color="#1f7a55" /><stop offset=".55" stop-color="#125339" /><stop offset="1" stop-color="#0a3424" />
          </radialGradient>
          <linearGradient id="tv-rail" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#2b2420" /><stop offset=".5" stop-color="#14100e" /><stop offset="1" stop-color="#060505" />
          </linearGradient>
        </defs>
        <ellipse cx="500" cy="306" rx="492" ry="286" fill="#000" opacity=".45" />
        <ellipse cx="500" cy="300" rx="490" ry="282" fill="url(#tv-rail)" />
        <ellipse cx="500" cy="300" rx="488" ry="280" fill="none" stroke="rgba(255,235,200,.10)" stroke-width="2" />
        <ellipse cx="500" cy="300" rx="430" ry="226" fill="#c9a257" />
        <ellipse cx="500" cy="300" rx="426" ry="222" fill="url(#tv-felt)" />
        <ellipse class="grain" cx="500" cy="300" rx="426" ry="222" fill="#808080" filter="url(#grain)" />
        <ellipse cx="500" cy="300" rx="330" ry="150" fill="none" stroke="#e2c27a" stroke-opacity=".38" stroke-width="2" stroke-dasharray="2 10" stroke-linecap="round" />
      </svg>
      <div class="tv-center">
        <span class="tv-label">{showMoney ? 'סך הכניסות הערב' : 'כניסות הערב'}</span>
        <span class="tv-pot">{showMoney ? <Money a={sum.total} tick /> : <Num n={sum.buyins} tick />}</span>
        {showMoney && (
          <span class="tv-sub">
            <span class="tv-bar" role="progressbar" aria-label="אחוז שנגבה" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(collected * 100)}>
              <i style={{ width: `${collected * 100}%` }} />
            </span>
            <span>נגבו <Money a={sum.collected} /> · {Math.round(collected * 100)}%</span>
          </span>
        )}
      </div>
      {showPlayers && shown.map(({ p, l }, i) => {
        const t = -Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / n;
        const style = { left: `${50 + 47 * Math.cos(t)}%`, top: `${50 + 45 * Math.sin(t)}%`, '--d': `${i * 40}ms` } as JSX.CSSProperties;
        const label = `${p.name}: ${l.buyins} כניסות, ${l.status === 'paid' ? 'שולם' : l.status === 'partial' ? 'שולם חלקית' : 'טרם שולם'}`;
        return (
          <button key={p.id} class={`seat st-${l.status}`} style={style} aria-label={label} title={p.name}
            onClick={() => openPlayerNight(night.id, p.id)} tabIndex={admin ? 0 : -1}>
            <Avatar p={p} size={40} status={l.status} />
            {l.buyins > 0 && <b class="seat-n num">{l.buyins}</b>}
          </button>
        );
      })}
      {seats.length > max && <span class="seat more">+{seats.length - max}</span>}
    </div>
  );
}

function PayLink({ admin, owed }: { admin: boolean; owed: number }) {
  const { s } = useSnap();
  const pay = s.settings.payment;
  const has = pay.provider !== 'none' && /^https:\/\//.test(pay.url);
  if (!has) {
    return admin ? (
      <a class="paylink empty" href="#settings"><Icon name="link" /><span><b>אין קישור לקבוצת תשלום</b><small>הגדירו קישור ל-Bit או PayBox בהגדרות</small></span><Icon name="chevron" /></a>
    ) : null;
  }
  const brand = pay.provider === 'bit' ? 'Bit' : pay.provider === 'paybox' ? 'PayBox' : '';
  return (
    <a class={`paylink ${pay.provider}`} href={pay.url} target="_blank" rel="noopener noreferrer">
      <span class="pl-mark">{brand || <Icon name="link" />}</span>
      <span><b>{owed > 0 ? `לתשלום ב${brand ? `-${brand}` : 'קבוצה'}` : pay.label}</b>
        <small>{owed > 0 ? `${pay.label} · ` : ''}התשלום מחוץ למערכת. „שולם" מסומן ידנית ע״י המנהל.</small></span>
      <Icon name="external" />
    </a>
  );
}

function PlayerCard({ p, line, night, admin, showMoney, i }: { p: Player; line: Line; night: Night; admin: boolean; showMoney: boolean; i: number }) {
  const [bump, setBump] = useState(0);
  const paidPct = pct(Math.min(line.paid, line.total), line.total);
  const add = () => once(`buy-${p.id}`, () => {
    const u = A.addBuyIn(night.id, p.id);
    if (!u) return;
    setBump(b => b + 1);
    buzz();
    toast(`נוספה כניסה ל${p.name} · ${money(night.buyIn)}`, { undo: u });
  });
  return (
    <article class={`pcard st-${line.status}`} style={{ '--i': i } as JSX.CSSProperties}>
      <button class="pc-top" onClick={() => openPlayerNight(night.id, p.id)} aria-label={`פרטים${admin ? ' ועריכה' : ''}: ${p.name}`}>
        <Avatar p={p} size={52} status={line.status} />
        <span class="pc-who"><b>{p.name}</b>{p.nickname ? <small>{p.nickname}</small> : null}</span>
        <StatusPill s={line.status} small />
      </button>
      <div class="pc-mid">
        <div class="pc-buyins">
          <ChipStack n={line.buyins} bump={bump} />
          <span><b class="num" key={line.buyins}>{line.buyins}</b><small>כניסות</small></span>
        </div>
        {showMoney && (
          <dl class="pc-figs">
            <div><dt>סה״כ</dt><dd><Money a={line.total} tick /></dd></div>
            <div><dt>שולם</dt><dd><Money a={line.paid} tick /></dd></div>
            <div class={line.owed ? 'owed' : line.credit ? 'credit' : ''}><dt>{line.credit ? 'זיכוי' : 'יתרה'}</dt><dd><Money a={line.credit || line.owed} tick /></dd></div>
          </dl>
        )}
      </div>
      {showMoney && (
        <div class="pc-bar" role="progressbar" aria-label={`שולם ${Math.round(paidPct * 100)}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(paidPct * 100)}>
          <i style={{ width: `${paidPct * 100}%` }} />
        </div>
      )}
      {admin && (
        <div class="pc-acts">
          <button class="btn buyin" onClick={add}>
            <Icon name="plus" /> כניסה <small><Money a={night.buyIn} /></small>
            {bump > 0 && <span class="float" key={bump} aria-hidden="true">+{money(night.buyIn)}</span>}
          </button>
          {line.owed > 0
            ? <button class="btn pay" onClick={() => openPay(night.id, p.id)}><Icon name="coins" /> תשלום</button>
            : <button class="btn pay done" onClick={() => openPlayerNight(night.id, p.id)} disabled={line.status === 'none'}>
              <Icon name="check" /> {line.status === 'none' ? 'אין חוב' : 'שולם'}</button>}
        </div>
      )}
    </article>
  );
}

/* ---------------- no active night ---------------- */
function NoNight() {
  const { s, role } = useSnap();
  const admin = role === 'admin';
  const last = sortedNights(s).find(n => n.status === 'closed');
  const lastSum = last ? summarize(s, last) : null;
  const debtors = s.players
    .map(p => ({ p, lt: lifetime(s, p.id) }))
    .filter(x => x.lt.owed > 0)
    .sort((a, b) => b.lt.owed - a.lt.owed);
  const showMoney = admin || s.settings.viewer.amounts;
  return (
    <div class="screen game">
      <section class="hero felt quiet" aria-label="אין ערב פעיל">
        <div class="hero-in">
          <div class="hero-head">
            <p class="group">{s.settings.groupName}</p>
            <h1>השולחן מחכה</h1>
            <p class="lead">אין ערב פעיל כרגע. {admin ? 'פתחו ערב חדש, בחרו שחקנים מהמאגר ותתחילו לרשום כניסות.' : 'כשהמנהל יפתח ערב, הוא יופיע כאן.'}</p>
            {admin && <button class="btn gold xl" onClick={openNewNight}><Icon name="spade" /> פתיחת ערב חדש</button>}
          </div>
          <div class="table-viz empty-table">
            <svg class="tv-svg" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">
              <ellipse cx="500" cy="300" rx="490" ry="282" fill="#120f0d" />
              <ellipse cx="500" cy="300" rx="430" ry="226" fill="#c9a257" />
              <ellipse cx="500" cy="300" rx="426" ry="222" fill="#0f4630" />
              <ellipse class="grain" cx="500" cy="300" rx="426" ry="222" fill="#808080" filter="url(#grain)" />
              <ellipse cx="500" cy="300" rx="330" ry="150" fill="none" stroke="#e2c27a" stroke-opacity=".3" stroke-width="2" stroke-dasharray="2 10" stroke-linecap="round" />
            </svg>
            <div class="tv-center"><ChipStack n={3} /><span class="tv-label">הקלפים בצד. הצ׳יפים מוכנים.</span></div>
          </div>
        </div>
      </section>
      <div class="two-col">
        {last && lastSum && (
          <section class="panel">
            <h2>הערב האחרון</h2>
            <p class="muted">{last.name} · {dateShort(last.date)}</p>
            <dl class="stats4">
              <div><dt>שחקנים</dt><dd class="num">{lastSum.players}</dd></div>
              <div><dt>כניסות</dt><dd class="num">{lastSum.buyins}</dd></div>
              {showMoney && <div><dt>סה״כ</dt><dd><Money a={lastSum.total} /></dd></div>}
              {showMoney && <div class={lastSum.owed ? 'hl' : ''}><dt>יתרה</dt><dd><Money a={lastSum.owed} /></dd></div>}
            </dl>
            <a class="btn ghost" href="#history"><Icon name="history" /> להיסטוריה</a>
          </section>
        )}
        {showMoney && (admin || s.settings.viewer.everyone) && (
          <section class="panel">
            <h2>חובות פתוחים מערבים קודמים</h2>
            {debtors.length === 0 ? <p class="muted">אין חובות פתוחים. כולם סגרו חשבון.</p> : (
              <ul class="mini-list">
                {debtors.slice(0, 6).map(({ p, lt }) => (
                  <li key={p.id}><button onClick={() => openPlayer(p.id)}><Avatar p={p} size={30} status="partial" /><span>{p.name}</span><Money a={lt.owed} /></button></li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

