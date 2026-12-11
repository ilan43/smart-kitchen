import { useMemo, useState } from 'preact/hooks';
import type { Agorot, AuditEvent, Entry, ID, PayMethod } from '../data/types';
import * as A from '../data/store';
import { activeNight, entriesFor, lifetime, lineFrom, sortedNights, summarize } from '../data/calc';
import { ILS, money, parseMoney } from '../data/money';
import { dateLong, dateShort, dayName, stamp, time, ymd } from '../data/dates';
import { Avatar, CHIP, Empty, Field, Money, Segmented, StatusPill, Toggle, once, useSnap } from '../ui/kit';
import { Icon } from '../ui/icons';
import { buzz, toast } from '../ui/toast';
import { closeSheet, confirmSheet, openSheet } from '../ui/sheets';

const METHODS: { v: PayMethod; label: string }[] = [
  { v: 'bit', label: 'Bit' }, { v: 'paybox', label: 'PayBox' }, { v: 'cash', label: 'מזומן' }, { v: 'transfer', label: 'העברה' }, { v: 'other', label: 'אחר' },
];

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;inset:0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false; }
}

const done = (text: string, undo: A.Undo) => { if (undo) { buzz(); toast(text, { undo }); } };

/* ====================================================================== *
 * Payment
 * ====================================================================== */
export const openPay = (nightId: ID, playerId: ID) => {
  const p = A.playerById(playerId);
  openSheet({ id: 'pay', title: `תשלום · ${p?.name ?? ''}`, size: 'sm', body: () => <PaySheet nightId={nightId} playerId={playerId} /> });
};

function PaySheet({ nightId, playerId }: { nightId: ID; playerId: ID }) {
  const { s } = useSnap();
  const line = lineFrom(entriesFor(s, nightId, playerId));
  const night = A.nightById(nightId);
  const pref = s.settings.payment.provider;
  const [method, setMethod] = useState<PayMethod>(pref === 'paybox' ? 'paybox' : pref === 'bit' ? 'bit' : 'cash');
  const [raw, setRaw] = useState('');
  const amt = parseMoney(raw);
  const over = amt !== null && amt > line.owed ? amt - line.owed : 0;
  const quick = useMemo(() => {
    const q = new Set<number>([ILS(20), night?.buyIn ?? ILS(50), Math.round(line.owed / 2 / 1000) * 1000, ILS(100)]);
    return [...q].filter(v => v > 0 && v < line.owed).sort((a, b) => a - b).slice(0, 4);
  }, [line.owed, night?.buyIn]);

  const record = (a: Agorot) => once(`pay-${playerId}`, () => {
    const u = A.addPayment(nightId, playerId, a, method);
    if (u) { closeSheet('pay'); done(`נרשם תשלום ${money(a)} · ${A.playerById(playerId)?.name}`, u); }
  }, 1200);

  return (
    <div class="pay">
      <dl class="trio">
        <div><dt>סה״כ</dt><dd><Money a={line.total} /></dd></div>
        <div><dt>שולם</dt><dd><Money a={line.paid} /></dd></div>
        <div class="hl"><dt>{line.credit ? 'זיכוי' : 'יתרה'}</dt><dd><Money a={line.credit || line.owed} /></dd></div>
      </dl>
      <p class="label">אמצעי תשלום</p>
      <Segmented label="אמצעי תשלום" value={method} options={METHODS} onChange={setMethod} size="sm" />
      {line.owed > 0 ? (
        <button class="btn gold xl" data-autofocus onClick={() => record(line.owed)}>
          <Icon name="check" /> סמן ששולם במלואו · <Money a={line.owed} />
        </button>
      ) : (
        <p class="note ok"><Icon name="check" size={18} /> אין יתרה פתוחה לשחקן הזה.</p>
      )}
      <div class="divider"><span>או תשלום חלקי</span></div>
      {quick.length > 0 && (
        <div class="quick">
          {quick.map(q => <button key={q} class="qchip" onClick={() => setRaw(String(q / 100))}><Money a={q} /></button>)}
        </div>
      )}
      <div class="amount-row">
        <Field id="pay-amt" label="סכום" error={raw && amt === null ? 'הזן סכום תקין, למשל 25 או 37.5' : undefined}
          hint={over ? `הסכום גבוה מהיתרה — ייווצר זיכוי של ${money(over)}` : undefined} warn={!!over}>
          <div class="money-input"><span>₪</span>
            <input id="pay-amt" inputMode="decimal" dir="ltr" autocomplete="off" placeholder="0" value={raw}
              onInput={e => setRaw((e.target as HTMLInputElement).value)} />
          </div>
        </Field>
        <button class="btn" disabled={!amt} onClick={() => amt && record(amt)}>רשום תשלום</button>
      </div>
      <p class="fine"><Icon name="info" size={16} /> המערכת לא מחזיקה כספים ולא מאמתת תשלומים. סמנו תשלום רק אחרי שווידאתם שהכסף התקבל.</p>
    </div>
  );
}

/* ====================================================================== *
 * Player in a night: buy-ins, payments, ledger, corrections
 * ====================================================================== */
export const openPlayerNight = (nightId: ID, playerId: ID) => {
  const p = A.playerById(playerId);
  const n = A.nightById(nightId);
  openSheet({
    id: 'pn', title: p?.name ?? 'שחקן', sub: n ? `${n.name} · ${dateShort(n.date)}` : undefined,
    body: () => <PlayerNight nightId={nightId} playerId={playerId} />,
  });
};

function PlayerNight({ nightId, playerId }: { nightId: ID; playerId: ID }) {
  const { s, role } = useSnap();
  const night = s.nights.find(n => n.id === nightId);
  const p = s.players.find(x => x.id === playerId);
  const [showVoid, setShowVoid] = useState(false);
  const [custom, setCustom] = useState<string | null>(null);
  if (!night || !p) return <Empty title="הרישום לא נמצא" />;
  const list = entriesFor(s, nightId, playerId);
  const line = lineFrom(list);
  const admin = role === 'admin';
  const hideMoney = !admin && !s.settings.viewer.amounts;
  const voided = list.filter(e => e.voided).length;
  const rows = [...list].filter(e => showVoid || !e.voided).sort((a, b) => b.at - a.at);
  const customAmt = custom !== null ? parseMoney(custom) : null;

  return (
    <div class="pn">
      <div class="pn-head">
        <Avatar p={p} size={64} status={line.status} />
        <div>
          <StatusPill s={line.status} />
          {p.nickname && <p class="muted">{p.nickname}</p>}
        </div>
      </div>
      {night.status === 'closed' && admin && (
        <p class="note warn"><Icon name="lock" size={18} /> הערב סגור. כל שינוי כאן יתועד ביומן השינויים כתיקון מאוחר.</p>
      )}
      {!hideMoney && (
        <dl class="trio">
          <div><dt>סה״כ</dt><dd><Money a={line.total} tick /></dd></div>
          <div><dt>שולם</dt><dd><Money a={line.paid} tick /></dd></div>
          <div class="hl"><dt>{line.credit ? 'זיכוי' : 'יתרה'}</dt><dd><Money a={line.credit || line.owed} tick /></dd></div>
        </dl>
      )}
      <div class="stepper" aria-label="כניסות">
        {admin && (
          <button class="step" aria-label="הורד כניסה אחרונה" disabled={line.buyins === 0}
            onClick={() => once(`rm-${playerId}`, () => done(`הורדה כניסה · ${p.name}`, A.removeLastBuyIn(nightId, playerId)))}>
            <Icon name="minus" size={26} />
          </button>
        )}
        <div class="step-val"><b class="num">{line.buyins}</b><span>כניסות{!hideMoney && <> · <Money a={night.buyIn} /> לכניסה</>}</span></div>
        {admin && (
          <button class="step plus" aria-label="הוסף כניסה"
            onClick={() => once(`buy-${playerId}`, () => done(`נוספה כניסה · ${p.name}`, A.addBuyIn(nightId, playerId)))}>
            <Icon name="plus" size={26} />
          </button>
        )}
      </div>
      {admin && (
        <div class="row-acts wrap">
          <button class="btn gold" onClick={() => openPay(nightId, playerId)}><Icon name="coins" /> רישום תשלום</button>
          {custom === null
            ? <button class="btn ghost" onClick={() => setCustom('')}><Icon name="plus" /> כניסה בסכום אחר</button>
            : (
              <div class="amount-row inline">
                <div class="money-input"><span>₪</span>
                  <input aria-label="סכום כניסה" inputMode="decimal" dir="ltr" value={custom} data-autofocus
                    onInput={e => setCustom((e.target as HTMLInputElement).value)} placeholder="25" />
                </div>
                <button class="btn" disabled={!customAmt} onClick={() => customAmt && once(`cbuy-${playerId}`, () => {
                  done(`נוספה כניסה ${money(customAmt)} · ${p.name}`, A.addBuyIn(nightId, playerId, customAmt)); setCustom(null);
                })}>הוסף</button>
                <button class="icon-btn" aria-label="ביטול" onClick={() => setCustom(null)}><Icon name="x" /></button>
              </div>
            )}
        </div>
      )}

      <div class="sec-head">
        <h3>רישומים</h3>
        {voided > 0 && <button class="link" onClick={() => setShowVoid(!showVoid)}>{showVoid ? 'הסתר מבוטלים' : `הצג מבוטלים (${voided})`}</button>}
      </div>
      {rows.length === 0 ? <p class="muted pad">אין רישומים עדיין.</p> : (
        <ul class="ledger">{rows.map(e => <LedgerRow key={e.id} e={e} admin={admin} hideMoney={hideMoney} />)}</ul>
      )}
      {admin && line.buyins === 0 && line.paid === 0 && night.participants.includes(playerId) && (
        <button class="btn ghost danger-text" onClick={() => { if (A.removeParticipant(nightId, playerId)) closeSheet('pn'); }}>
          <Icon name="x" /> הסר את {p.name} מהערב
        </button>
      )}
    </div>
  );
}

const VOID_REASONS = ['נרשם בטעות', 'נרשם כפול', 'סכום שגוי'];

function LedgerRow({ e, admin, hideMoney }: { e: Entry; admin: boolean; hideMoney: boolean }) {
  const [mode, setMode] = useState<null | 'fix' | 'void'>(null);
  const [raw, setRaw] = useState(String(e.amount / 100));
  const [reason, setReason] = useState('');
  const amt = parseMoney(raw);
  const pay = e.kind === 'payment';
  return (
    <li class={`lrow${e.voided ? ' voided' : ''}`}>
      <div class="lmain">
        <span class={`lico ${pay ? 'pay' : 'buy'}`}><Icon name={pay ? 'coins' : 'plus'} size={18} /></span>
        <div class="ltext">
          <b>{pay ? `תשלום · ${A.methodLabel(e.method)}` : 'כניסה'}{e.correctionOf && <em class="tag">תיקון</em>}</b>
          <small>{time(e.at)}{e.voided ? ` · בוטל: ${e.voided.reason}` : ''}</small>
        </div>
        {!hideMoney && <span class={`lamt ${pay ? 'pos' : ''}`}><Money a={e.amount} /></span>}
      </div>
      {admin && !e.voided && mode === null && (
        <div class="lacts">
          <button class="link" onClick={() => setMode('fix')}><Icon name="edit" size={16} /> תיקון סכום</button>
          <button class="link danger-text" onClick={() => setMode('void')}><Icon name="x" size={16} /> ביטול רישום</button>
        </div>
      )}
      {admin && e.voided && (
        <div class="lacts"><button class="link" onClick={() => done('הרישום שוחזר', A.restoreEntry(e.id))}><Icon name="restore" size={16} /> שחזור</button></div>
      )}
      {mode === 'fix' && (
        <div class="lform">
          <div class="amount-row inline">
            <div class="money-input"><span>₪</span>
              <input aria-label="סכום מתוקן" inputMode="decimal" dir="ltr" value={raw} data-autofocus onInput={ev => setRaw((ev.target as HTMLInputElement).value)} />
            </div>
            <input class="txt" aria-label="סיבת התיקון" placeholder="סיבה (לא חובה)" value={reason} onInput={ev => setReason((ev.target as HTMLInputElement).value)} />
          </div>
          <div class="row-acts">
            <button class="btn ghost" onClick={() => setMode(null)}>ביטול</button>
            <button class="btn gold" disabled={!amt || amt === e.amount} onClick={() => { if (amt) { done(`הסכום תוקן ל-${money(amt)}`, A.correctEntry(e.id, amt, reason)); setMode(null); } }}>שמירת תיקון</button>
          </div>
        </div>
      )}
      {mode === 'void' && (
        <div class="lform">
          <p class="label">למה לבטל?</p>
          <div class="quick">{VOID_REASONS.map(r => <button key={r} class={`qchip${reason === r ? ' on' : ''}`} onClick={() => setReason(r)}>{r}</button>)}</div>
          <div class="row-acts">
            <button class="btn ghost" onClick={() => setMode(null)}>חזרה</button>
            <button class="btn danger" onClick={() => { done('הרישום בוטל', A.voidEntry(e.id, reason || 'בוטל ע״י המנהל')); setMode(null); }}>בטל רישום</button>
          </div>
        </div>
      )}
    </li>
  );
}

/* ====================================================================== *
 * Picking players (new night / add to night)
 * ====================================================================== */
function PlayerPicker({ picked, setPicked, exclude = [] }: { picked: ID[]; setPicked: (ids: ID[]) => void; exclude?: ID[] }) {
  const { s } = useSnap();
  const [q, setQ] = useState('');
  const [newName, setNewName] = useState('');
  const pool = s.players.filter(p => !p.archived && !exclude.includes(p.id));
  const shown = pool.filter(p => !q || p.name.includes(q) || p.nickname.includes(q));
  const toggle = (id: ID) => setPicked(picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id]);
  const last = sortedNights(s).find(n => n.status === 'closed');
  const add = () => {
    const id = A.addPlayer({ name: newName, nickname: '', color: s.players.length % CHIP.length });
    if (id) { setPicked([...picked, id]); setNewName(''); toast(`${newName.trim()} נוסף למאגר`); }
  };
  return (
    <div class="picker">
      <div class="pick-tools">
        <div class="search"><Icon name="search" size={18} />
          <input type="search" aria-label="חיפוש שחקן" placeholder="חיפוש במאגר" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
        </div>
        {last && !exclude.length && (
          <button class="link" onClick={() => setPicked(last.participants.filter(id => pool.some(p => p.id === id)))}>כמו בערב הקודם</button>
        )}
        {picked.length > 0 && <button class="link" onClick={() => setPicked([])}>ניקוי</button>}
      </div>
      {shown.length === 0 ? <p class="muted pad">לא נמצאו שחקנים{q ? ` עבור „${q}"` : ''}.</p> : (
        <div class="pick-grid">
          {shown.map(p => (
            <button key={p.id} type="button" role="checkbox" aria-checked={picked.includes(p.id)} class={`pick${picked.includes(p.id) ? ' on' : ''}`} onClick={() => toggle(p.id)}>
              <Avatar p={p} size={36} />
              <span>{p.name}</span>
              <i class="tick"><Icon name="check" size={16} /></i>
            </button>
          ))}
        </div>
      )}
      <div class="amount-row inline add-new">
        <input class="txt" aria-label="שם שחקן חדש" placeholder="שחקן חדש? הקלידו שם" value={newName}
          onInput={e => setNewName((e.target as HTMLInputElement).value)} onKeyDown={e => { if (e.key === 'Enter' && newName.trim()) add(); }} />
        <button class="btn" disabled={!newName.trim()} onClick={add}><Icon name="plus" /> הוסף</button>
      </div>
    </div>
  );
}

export const openNewNight = () => openSheet({ id: 'new', title: 'פתיחת ערב חדש', size: 'lg', body: () => <NewNight /> });

function NewNight() {
  const { s } = useSnap();
  const today = ymd();
  const [name, setName] = useState(`ערב ${dayName(today)}`);
  const [date, setDate] = useState(today);
  const presets = [ILS(30), ILS(50), ILS(100)];
  const [buyIn, setBuyIn] = useState(s.settings.defaultBuyIn);
  const [customRaw, setCustomRaw] = useState(presets.includes(s.settings.defaultBuyIn) ? '' : String(s.settings.defaultBuyIn / 100));
  const [picked, setPicked] = useState<ID[]>([]);
  const custom = parseMoney(customRaw);
  const amount = customRaw ? custom : buyIn;
  const open = () => {
    if (!amount) return;
    const id = A.createNight({ name, date, buyIn: amount, participants: picked });
    if (id) { closeSheet('new'); buzz(12); toast(`הערב נפתח · ${picked.length} שחקנים`); location.hash = 'game'; }
  };
  return (
    <div class="form">
      <div class="grid2">
        <Field id="nn-name" label="שם הערב"><input id="nn-name" class="txt" value={name} onInput={e => setName((e.target as HTMLInputElement).value)} /></Field>
        <Field id="nn-date" label="תאריך"><input id="nn-date" class="txt" type="date" value={date} onInput={e => setDate((e.target as HTMLInputElement).value || today)} /></Field>
      </div>
      <p class="label">סכום כניסה</p>
      <div class="buyin-pick">
        <Segmented label="סכום כניסה" value={customRaw ? 'x' : String(buyIn)}
          options={[...presets.map(p => ({ v: String(p), label: money(p) })), { v: 'x', label: 'אחר' }]}
          onChange={v => { if (v === 'x') setCustomRaw(String(buyIn / 100)); else { setCustomRaw(''); setBuyIn(Number(v)); } }} />
        {customRaw !== '' && (
          <div class="money-input"><span>₪</span><input aria-label="סכום כניסה מותאם" inputMode="decimal" dir="ltr" value={customRaw} onInput={e => setCustomRaw((e.target as HTMLInputElement).value)} /></div>
        )}
      </div>
      <div class="sec-head"><h3>משתתפים</h3><span class="count">{picked.length ? `נבחרו ${picked.length}` : 'בחרו מהמאגר'}</span></div>
      <PlayerPicker picked={picked} setPicked={setPicked} />
      <div class="sticky-cta">
        <button class="btn gold xl" disabled={!picked.length || !amount} onClick={open}>
          <Icon name="spade" /> פתח ערב{picked.length ? ` · ${picked.length} שחקנים` : ''}
        </button>
      </div>
    </div>
  );
}

export const openAddPlayers = (nightId: ID) => openSheet({ id: 'addp', title: 'הוספת שחקנים לערב', size: 'lg', body: () => <AddPlayers nightId={nightId} /> });
function AddPlayers({ nightId }: { nightId: ID }) {
  const { s } = useSnap();
  const night = s.nights.find(n => n.id === nightId);
  const [picked, setPicked] = useState<ID[]>([]);
  if (!night) return null;
  return (
    <div class="form">
      <PlayerPicker picked={picked} setPicked={setPicked} exclude={night.participants} />
      <div class="sticky-cta">
        <button class="btn gold xl" disabled={!picked.length} onClick={() => { A.addParticipants(nightId, picked); closeSheet('addp'); toast(`נוספו ${picked.length} שחקנים לערב`); }}>
          <Icon name="plus" /> הוסף לערב{picked.length ? ` · ${picked.length}` : ''}
        </button>
      </div>
    </div>
  );
}

/* ====================================================================== *
 * Close night
 * ====================================================================== */
export const openClose = (nightId: ID) => openSheet({ id: 'close', title: 'סגירת הערב', size: 'sm', body: () => <CloseNight nightId={nightId} /> });
function CloseNight({ nightId }: { nightId: ID }) {
  const { s } = useSnap();
  const night = s.nights.find(n => n.id === nightId);
  if (!night) return null;
  const sum = summarize(s, night);
  const open = [...sum.lines].filter(([, l]) => l.owed > 0);
  return (
    <div class="form">
      <dl class="trio">
        <div><dt>סה״כ</dt><dd><Money a={sum.total} /></dd></div>
        <div><dt>שולם</dt><dd><Money a={sum.collected} /></dd></div>
        <div class="hl"><dt>יתרה</dt><dd><Money a={sum.owed} /></dd></div>
      </dl>
      {open.length > 0 ? (
        <>
          <p class="label">יתרות פתוחות ({open.length})</p>
          <ul class="mini-list">
            {open.map(([pid, l]) => { const p = A.playerById(pid)!; return (
              <li key={pid}><Avatar p={p} size={30} status={l.status} /><span>{p.name}</span><Money a={l.owed} /></li>
            ); })}
          </ul>
          <p class="fine">היתרות יישארו במעקב בהיסטוריה ובכרטיס השחקן, וניתן לרשום תשלום גם אחרי הסגירה.</p>
        </>
      ) : <p class="note ok"><Icon name="check" size={18} /> כל הכניסות שולמו. אפשר לסגור בראש שקט.</p>}
      <button class="btn gold xl" onClick={() => {
        const u = A.closeNight(nightId);
        if (u) { closeSheet('close'); buzz(14); toast('הערב נסגר ונשמר בארכיון', { undo: u }); }
      }}><Icon name="flag" /> סגור את הערב</button>
    </div>
  );
}

/* ====================================================================== *
 * Share summary (WhatsApp / copy)
 * ====================================================================== */
export function summaryText(nightId: ID, details: boolean): string {
  const { s } = A.getSnap();
  const night = A.nightById(nightId);
  if (!night) return '';
  const sum = summarize(s, night);
  const lines = [
    `♠ ${night.name} — ${dateShort(night.date)}`,
    `${sum.players} שחקנים · ${sum.buyins} כניסות · סה״כ ${money(sum.total)}`,
    `שולם ${money(sum.collected)} · יתרה לתשלום ${money(sum.owed)}`,
  ];
  if (details) {
    lines.push('', 'פירוט:');
    for (const [pid, l] of sum.lines) {
      const p = A.playerById(pid);
      if (!p || l.status === 'none') continue;
      const st = l.status === 'paid' ? 'שולם ✓' : `יתרה ${money(l.owed)}`;
      lines.push(`• ${p.name} — ${l.buyins} כניסות · ${money(l.total)} · ${st}`);
    }
  }
  const pay = s.settings.payment;
  if (pay.provider !== 'none' && pay.url && sum.owed > 0) lines.push('', `לתשלום (${pay.label}): ${pay.url}`);
  return lines.join('\n');
}

export const openShare = (nightId: ID) => openSheet({ id: 'share', title: 'שיתוף סיכום', size: 'sm', body: () => <Share nightId={nightId} /> });
function Share({ nightId }: { nightId: ID }) {
  useSnap();
  const [details, setDetails] = useState(true);
  const text = summaryText(nightId, details);
  return (
    <div class="form">
      <Toggle on={details} onChange={setDetails} label="כלול פירוט לפי שחקן" hint="כבו כדי לשתף רק סכומים כוללים" />
      <pre class="share-preview" dir="rtl">{text}</pre>
      <div class="row-acts">
        <a class="btn whatsapp" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" /> שליחה ב-WhatsApp</a>
        <button class="btn ghost" onClick={async () => toast((await copyText(text)) ? 'הסיכום הועתק' : 'ההעתקה נחסמה בדפדפן', { tone: 'info' })}><Icon name="copy" /> העתקה</button>
      </div>
      <p class="fine">השיתוף נשלח רק למי שתבחרו ב-WhatsApp. שום מידע לא מתפרסם בפומבי.</p>
    </div>
  );
}

/* ====================================================================== *
 * Player profile (roster)
 * ====================================================================== */
export const openPlayer = (playerId: ID) => {
  const p = A.playerById(playerId);
  openSheet({ id: 'player', title: p?.name ?? 'שחקן', size: 'lg', body: () => <PlayerProfile id={playerId} /> });
};
export const openNewPlayer = () => openSheet({ id: 'player-new', title: 'שחקן חדש', size: 'sm', body: () => <PlayerForm /> });

function PlayerForm({ id }: { id?: ID }) {
  const { s } = useSnap();
  const p = id ? s.players.find(x => x.id === id) : undefined;
  const [name, setName] = useState(p?.name ?? '');
  const [nick, setNick] = useState(p?.nickname ?? '');
  const [color, setColor] = useState(p?.color ?? s.players.length % CHIP.length);
  const [err, setErr] = useState('');
  const dup = s.players.some(x => x.id !== id && x.name.trim() === name.trim() && name.trim());
  const save = () => {
    if (!name.trim()) { setErr('יש להזין שם'); return; }
    if (p) { A.updatePlayer(p.id, { name, nickname: nick, color }); toast('פרטי השחקן נשמרו'); }
    else if (A.addPlayer({ name, nickname: nick, color })) { closeSheet('player-new'); toast(`${name.trim()} נוסף למאגר`); }
  };
  return (
    <div class="form">
      <div class="pf-preview"><Avatar p={{ name: name || '?', color }} size={72} /></div>
      <div class="grid2">
        <Field id="pf-name" label="שם" error={err || undefined} hint={dup ? 'כבר קיים שחקן בשם הזה' : undefined} warn={dup}>
          <input id="pf-name" class="txt" value={name} data-autofocus={!p || undefined} onInput={e => { setName((e.target as HTMLInputElement).value); setErr(''); }} />
        </Field>
        <Field id="pf-nick" label="כינוי (לא חובה)"><input id="pf-nick" class="txt" value={nick} onInput={e => setNick((e.target as HTMLInputElement).value)} /></Field>
      </div>
      <p class="label">צבע הצ׳יפ</p>
      <div class="swatches" role="radiogroup" aria-label="צבע הצ׳יפ">
        {CHIP.map((c, i) => (
          <button key={i} type="button" role="radio" aria-checked={color === i} aria-label={c.name} class={color === i ? 'on' : ''} style={{ background: c.c }} onClick={() => setColor(i)} />
        ))}
      </div>
      <button class="btn gold xl" onClick={save}><Icon name="check" /> {p ? 'שמירה' : 'הוספה למאגר'}</button>
    </div>
  );
}

function PlayerProfile({ id }: { id: ID }) {
  const { s, role } = useSnap();
  const [edit, setEdit] = useState(false);
  const p = s.players.find(x => x.id === id);
  if (!p) return <Empty title="השחקן לא נמצא" />;
  const lt = lifetime(s, id);
  const admin = role === 'admin';
  const hideMoney = !admin && !s.settings.viewer.amounts;
  return (
    <div class="profile">
      <div class="pf-top">
        <Avatar p={p} size={80} />
        <div>
          <h3>{p.name}</h3>
          <p class="muted">{p.nickname ? `${p.nickname} · ` : ''}{lt.lastDate ? `שיחק לאחרונה ${dateShort(lt.lastDate)}` : 'עוד לא שיחק'}</p>
          {p.archived && <span class="pill st-none sm"><Icon name="archive" size={14} /> בארכיון</span>}
        </div>
      </div>
      <dl class="stats4">
        <div><dt>ערבים</dt><dd class="num">{lt.nights}</dd></div>
        <div><dt>כניסות</dt><dd class="num">{lt.buyins}</dd></div>
        {!hideMoney && <div><dt>סה״כ</dt><dd><Money a={lt.total} /></dd></div>}
        {!hideMoney && <div class={lt.owed ? 'hl' : ''}><dt>יתרה פתוחה</dt><dd><Money a={lt.owed} /></dd></div>}
      </dl>
      {admin && (edit ? <PlayerForm id={id} /> : (
        <div class="row-acts wrap">
          <button class="btn ghost" onClick={() => setEdit(true)}><Icon name="edit" /> עריכת פרטים</button>
          {p.archived
            ? <button class="btn ghost" onClick={() => done(`${p.name} הוחזר מהארכיון`, A.setArchived(id, false))}><Icon name="restore" /> החזרה מהארכיון</button>
            : <button class="btn ghost" onClick={() => confirmSheet({
              title: 'העברה לארכיון', ok: 'העבר לארכיון', tone: 'gold',
              text: <p>{p.name} לא יופיע בבחירת משתתפים לערבים חדשים. כל ההיסטוריה והרישומים נשמרים, ואפשר להחזיר בכל עת.</p>,
              onOk: () => done(`${p.name} הועבר לארכיון`, A.setArchived(id, true)),
            })}><Icon name="archive" /> העברה לארכיון</button>}
        </div>
      ))}
      <div class="sec-head"><h3>היסטוריית רישומים</h3><span class="count">{lt.rows.length} ערבים</span></div>
      {lt.rows.length === 0 ? <p class="muted pad">אין עדיין רישומים לשחקן.</p> : (
        <ul class="hist-rows">
          {lt.rows.map(({ night, line }) => (
            <li key={night.id}>
              <button onClick={() => openPlayerNight(night.id, id)}>
                <span class="hr-date"><b>{dateShort(night.date)}</b><small>{night.name}</small></span>
                <span class="hr-num"><b class="num">{line.buyins}</b><small>כניסות</small></span>
                {!hideMoney && <span class="hr-num"><Money a={line.total} /><small>{line.owed ? <>יתרה <Money a={line.owed} /></> : 'סגור'}</small></span>}
                <StatusPill s={line.status} small />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ====================================================================== *
 * Night detail (history)
 * ====================================================================== */
export const openNight = (nightId: ID) => {
  const n = A.nightById(nightId);
  openSheet({ id: 'night', title: n?.name ?? 'ערב', sub: n ? dateLong(n.date) : undefined, size: 'lg', body: () => <NightDetail id={nightId} /> });
};

function NightDetail({ id }: { id: ID }) {
  const { s, role } = useSnap();
  const [editing, setEditing] = useState(false);
  const night = s.nights.find(n => n.id === id);
  if (!night) return <Empty title="הערב לא נמצא" />;
  const sum = summarize(s, night);
  const admin = role === 'admin';
  const hideMoney = !admin && !s.settings.viewer.amounts;
  const hideOthers = !admin && !s.settings.viewer.everyone;
  const audit = s.audit.filter(a => a.nightId === id).slice(0, 12);
  const rows = [...sum.lines].map(([pid, l]) => ({ p: A.playerById(pid)!, l })).filter(r => r.p).sort((a, b) => b.l.total - a.l.total);
  const canEditRow = admin && (night.status === 'active' || editing);
  return (
    <div class="nd">
      <div class="nd-status">
        <span class={`live ${night.status}`}>{night.status === 'active' ? 'ערב פעיל' : `נסגר ${night.closedAt ? stamp(night.closedAt) : ''}`}</span>
        {!hideMoney && <span class="muted">כניסה <Money a={night.buyIn} /></span>}
      </div>
      <dl class="stats4">
        <div><dt>שחקנים</dt><dd class="num">{sum.players}</dd></div>
        <div><dt>כניסות</dt><dd class="num">{sum.buyins}</dd></div>
        {!hideMoney && <div><dt>סה״כ</dt><dd><Money a={sum.total} /></dd></div>}
        {!hideMoney && <div class={sum.owed ? 'hl' : ''}><dt>יתרה</dt><dd><Money a={sum.owed} /></dd></div>}
      </dl>
      {admin && night.status === 'closed' && !editing && (
        <button class="btn ghost" onClick={() => confirmSheet({
          title: 'עריכת ערב סגור', ok: 'המשך לעריכה', tone: 'gold',
          text: <p>הערב כבר נסגר. כל שינוי יתועד ביומן השינויים עם תאריך, שעה וסימון „תיקון מאוחר". הנתונים המקוריים לא נמחקים.</p>,
          onOk: () => setEditing(true),
        })}><Icon name="edit" /> תיקון נתונים</button>
      )}
      {editing && <p class="note warn"><Icon name="edit" size={18} /> מצב תיקון פעיל — לחצו על שחקן כדי לתקן רישומים.</p>}

      <div class="sec-head"><h3>פירוט לפי שחקן</h3></div>
      {hideOthers ? <p class="muted pad">המנהל הסתיר את הפירוט לפי שחקן.</p> : (
        <div class="scroll">
          <table class="ptable">
            <thead><tr><th>שחקן</th><th>כניסות</th>{!hideMoney && <><th>סה״כ</th><th>שולם</th><th>יתרה</th></>}<th>סטטוס</th></tr></thead>
            <tbody>
              {rows.map(({ p, l }) => (
                <tr key={p.id} class={canEditRow ? 'click' : ''} onClick={canEditRow ? () => openPlayerNight(id, p.id) : undefined}>
                  <td><span class="who"><Avatar p={p} size={28} />{p.name}</span></td>
                  <td class="num" data-l="כניסות">{l.buyins}</td>
                  {!hideMoney && <><td data-l="סה״כ"><Money a={l.total} /></td><td data-l="שולם"><Money a={l.paid} /></td><td data-l="יתרה" class={l.owed ? 'owed' : ''}><Money a={l.owed} /></td></>}
                  <td><StatusPill s={l.status} small /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div class="row-acts wrap">
        <button class="btn gold" onClick={() => openShare(id)}><Icon name="share" /> שיתוף סיכום</button>
        {admin && night.status === 'closed' && !activeNight(s) && (
          <button class="btn ghost" onClick={() => A.reopenNight(id)}><Icon name="restore" /> פתיחה מחדש</button>
        )}
      </div>
      {admin && audit.length > 0 && (
        <>
          <div class="sec-head"><h3>יומן שינויים לערב</h3></div>
          <AuditList items={audit} />
        </>
      )}
    </div>
  );
}

export function AuditList({ items }: { items: AuditEvent[] }) {
  return (
    <ol class="audit">
      {items.map(a => (
        <li key={a.id} class={a.late ? 'late' : ''}>
          <time>{stamp(a.at)}</time>
          <span>{a.text}{a.late && <em class="tag">תיקון מאוחר</em>}</span>
        </li>
      ))}
    </ol>
  );
}

/* ====================================================================== *
 * Admin unlock (PIN)
 * ====================================================================== */
export const openUnlock = () => openSheet({ id: 'pin', title: 'כניסת מנהל', size: 'sm', body: () => <Pin /> });
function Pin() {
  const [pin, setPin] = useState('');
  const [bad, setBad] = useState(false);
  const press = (d: string) => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next); setBad(false);
    if (next.length === 4) {
      setTimeout(() => {
        if (A.unlock(next)) { closeSheet('pin'); toast('מצב מנהל הופעל'); }
        else { setBad(true); setPin(''); buzz(40); }
      }, 120);
    }
  };
  return (
    <div class="pin">
      <div class={`pin-dots${bad ? ' bad' : ''}`} aria-live="polite" aria-label={bad ? 'קוד שגוי' : `${pin.length} מתוך 4 ספרות`}>
        {[0, 1, 2, 3].map(i => <i key={i} class={i < pin.length ? 'on' : ''} />)}
      </div>
      <p class={bad ? 'f-err' : 'muted'}>{bad ? 'קוד שגוי, נסו שוב' : 'הזינו קוד מנהל בן 4 ספרות'}</p>
      <div class="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button key={d} onClick={() => press(d)}>{d}</button>)}
        <span />
        <button onClick={() => press('0')}>0</button>
        <button aria-label="מחיקה" onClick={() => setPin(pin.slice(0, -1))}><Icon name="chevron" /></button>
      </div>
      <p class="fine center">בדמו הקוד הוא 1234. בגרסה המחוברת ההזדהות מתבצעת מול השרת.</p>
    </div>
  );
}

