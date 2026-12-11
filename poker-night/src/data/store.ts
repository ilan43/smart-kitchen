import type { Agorot, AuditEvent, Entry, ID, Night, PayMethod, Player, Role, Settings, State } from './types';
import { demoState, token } from './demo';
import { activeNight, entriesFor, lineFrom } from './calc';
import { money } from './money';
import { toast } from '../ui/toast';

/* ------------------------------------------------------------------ *
 * Persistence. Demo and live data never share a storage key.
 * ------------------------------------------------------------------ */
const KEYS = { demo: 'pokernight.demo.v1', live: 'pokernight.live.v1' } as const;
const ROLE_KEY = 'pokernight.role';
const MODE: State['mode'] = 'demo';

function storageOk(): boolean {
  try { localStorage.setItem('__pn', '1'); localStorage.removeItem('__pn'); return true; } catch { return false; }
}
const canStore = storageOk();

function read(): State | null {
  if (!canStore) return null;
  try {
    const raw = localStorage.getItem(KEYS[MODE]);
    if (!raw) return null;
    const s = JSON.parse(raw) as State;
    return s && s.v === 1 && Array.isArray(s.entries) ? s : null;
  } catch { return null; }
}
function write(s: State): boolean {
  if (!canStore) return false;
  try { localStorage.setItem(KEYS[MODE], JSON.stringify(s)); return true; } catch { return false; }
}

/* ------------------------------------------------------------------ *
 * Store
 * ------------------------------------------------------------------ */
export type Preview = null | 'loading' | 'error' | 'empty' | 'offline';
export interface Sync { online: boolean; persisted: boolean; lastSync: number; pending: number; peer: number }
export interface Snap { s: State; role: Role; sync: Sync; preview: Preview }

let state: State = read() ?? demoState();
if (!read()) write(state);

function readRole(): Role {
  try { return (sessionStorage.getItem(ROLE_KEY) as Role) || 'admin'; } catch { return 'admin'; }
}
let role: Role = readRole();
let preview: Preview = null;
let sync: Sync = {
  online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  persisted: canStore, lastSync: Date.now(), pending: 0, peer: 0,
};

let snap: Snap = { s: state, role, sync, preview };
const listeners = new Set<() => void>();
const emit = () => { snap = { s: state, role, sync, preview }; listeners.forEach(l => l()); };
export const getSnap = () => snap;
export const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---- realtime: other tabs / windows of this device ---- */
const tab = uid('t');
let bc: BroadcastChannel | null = null;
try { bc = new BroadcastChannel('pokernight-sync'); } catch { bc = null; }

function pullFromStorage(fromPeer: boolean) {
  const s = read();
  if (s && s.rev !== state.rev) {
    state = s;
    sync = { ...sync, lastSync: Date.now(), peer: fromPeer ? Date.now() : sync.peer };
    emit();
    if (fromPeer) toast('עודכן ממכשיר אחר', { tone: 'sync' });
  }
}
bc?.addEventListener('message', ev => { if (ev.data?.tab !== tab) pullFromStorage(true); });
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => { if (e.key === KEYS[MODE]) pullFromStorage(true); });
  window.addEventListener('online', () => {
    const had = sync.pending;
    sync = { ...sync, online: true, pending: 0, lastSync: Date.now() };
    emit();
    if (had) toast(`החיבור חזר · ${had} שינויים סונכרנו`, { tone: 'ok' });
  });
  window.addEventListener('offline', () => { sync = { ...sync, online: false }; emit(); });
}

function commit(next: State, ev?: Omit<AuditEvent, 'id' | 'at' | 'actor'>) {
  const now = Date.now();
  next.rev = state.rev + 1;
  next.savedAt = now;
  if (ev) next.audit = [{ id: uid('a'), at: now, actor: role, ...ev }, ...next.audit].slice(0, 400);
  state = next;
  const ok = write(state);
  const online = sync.online && preview !== 'offline';
  sync = { ...sync, persisted: ok, lastSync: online ? now : sync.lastSync, pending: online ? 0 : sync.pending + 1 };
  try { bc?.postMessage({ tab, rev: state.rev }); } catch { /* ignore */ }
  emit();
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */
export const playerById = (id: ID) => state.players.find(p => p.id === id);
export const nightById = (id: ID) => state.nights.find(n => n.id === id);
const pname = (id: ID) => playerById(id)?.name ?? 'שחקן';
const METHOD: Record<PayMethod, string> = { bit: 'Bit', paybox: 'PayBox', cash: 'מזומן', transfer: 'העברה', other: 'אחר' };
export const methodLabel = (m?: PayMethod) => (m ? METHOD[m] : '');

function canEdit(): boolean {
  if (role === 'admin') return true;
  toast('מצב צפייה — אין הרשאת עריכה', { tone: 'warn' });
  return false;
}

export type Undo = (() => void) | undefined;

/* ------------------------------------------------------------------ *
 * Ledger actions (append-only: corrections void + re-add)
 * ------------------------------------------------------------------ */
function addEntry(e: Omit<Entry, 'id' | 'at'>, text: string, type: string): Entry | null {
  const night = nightById(e.nightId);
  if (!night || !canEdit()) return null;
  if (!Number.isInteger(e.amount) || e.amount <= 0) { toast('סכום לא תקין', { tone: 'warn' }); return null; }
  const entry: Entry = { ...e, id: uid('e'), at: Date.now() };
  const nights = night.participants.includes(e.playerId)
    ? state.nights
    : state.nights.map(n => (n.id === night.id ? { ...n, participants: [...n.participants, e.playerId] } : n));
  commit({ ...state, nights, entries: [...state.entries, entry] }, {
    type, text, nightId: night.id, playerId: e.playerId, late: night.status === 'closed',
  });
  return entry;
}

export function addBuyIn(nightId: ID, playerId: ID, amount?: Agorot): Undo {
  const night = nightById(nightId);
  if (!night) return;
  const amt = amount ?? night.buyIn;
  const e = addEntry({ nightId, playerId, kind: 'buyin', amount: amt }, `כניסה ${money(amt)} · ${pname(playerId)}`, 'buyin');
  return e ? () => voidEntry(e.id, 'בוטל מיד לאחר הרישום') : undefined;
}

export function addPayment(nightId: ID, playerId: ID, amount: Agorot, method: PayMethod, note = ''): Undo {
  const e = addEntry({ nightId, playerId, kind: 'payment', amount, method, note: note || undefined },
    `תשלום ${money(amount)} (${METHOD[method]}) · ${pname(playerId)}`, 'payment');
  return e ? () => voidEntry(e.id, 'בוטל מיד לאחר הרישום') : undefined;
}

export function payInFull(nightId: ID, playerId: ID, method: PayMethod): Undo {
  const owed = lineFrom(entriesFor(state, nightId, playerId)).owed;
  if (owed <= 0) { toast('אין יתרה לתשלום', { tone: 'info' }); return; }
  return addPayment(nightId, playerId, owed, method);
}

export function voidEntry(id: ID, reason: string): Undo {
  const e = state.entries.find(x => x.id === id);
  if (!e || e.voided || !canEdit()) return;
  const night = nightById(e.nightId);
  const label = e.kind === 'buyin' ? 'כניסה' : 'תשלום';
  commit({ ...state, entries: state.entries.map(x => (x.id === id ? { ...x, voided: { at: Date.now(), reason } } : x)) }, {
    type: 'void', text: `בוטל רישום ${label} ${money(e.amount)} · ${pname(e.playerId)}${reason ? ` — ${reason}` : ''}`,
    nightId: e.nightId, playerId: e.playerId, late: night?.status === 'closed',
  });
  return () => restoreEntry(id);
}

export function restoreEntry(id: ID): Undo {
  const e = state.entries.find(x => x.id === id);
  if (!e || !e.voided || !canEdit()) return;
  commit({ ...state, entries: state.entries.map(x => (x.id === id ? { ...x, voided: undefined } : x)) }, {
    type: 'restore', text: `שוחזר רישום ${money(e.amount)} · ${pname(e.playerId)}`, nightId: e.nightId, playerId: e.playerId,
    late: nightById(e.nightId)?.status === 'closed',
  });
  return () => voidEntry(id, 'ביטול שחזור');
}

export function removeLastBuyIn(nightId: ID, playerId: ID): Undo {
  const last = entriesFor(state, nightId, playerId).filter(e => e.kind === 'buyin' && !e.voided).sort((a, b) => b.at - a.at)[0];
  if (!last) { toast('אין כניסות להורדה', { tone: 'info' }); return; }
  return voidEntry(last.id, 'הורדת כניסה');
}

export function correctEntry(id: ID, amount: Agorot, reason: string): Undo {
  const old = state.entries.find(x => x.id === id);
  if (!old || old.voided || !canEdit()) return;
  if (!Number.isInteger(amount) || amount <= 0) { toast('סכום לא תקין', { tone: 'warn' }); return; }
  if (amount === old.amount) return;
  const now = Date.now();
  const fresh: Entry = { ...old, id: uid('e'), amount, at: now, correctionOf: old.id, voided: undefined };
  const entries = state.entries.map(x => (x.id === id ? { ...x, voided: { at: now, reason: reason || 'תיקון סכום' } } : x));
  commit({ ...state, entries: [...entries, fresh] }, {
    type: 'correct', text: `תוקן רישום: ${money(old.amount)} ← ${money(amount)} · ${pname(old.playerId)}${reason ? ` — ${reason}` : ''}`,
    nightId: old.nightId, playerId: old.playerId, late: nightById(old.nightId)?.status === 'closed',
  });
  return () => {
    if (role !== 'admin') return;
    commit({
      ...state,
      entries: state.entries.filter(x => x.id !== fresh.id).map(x => (x.id === id ? { ...x, voided: undefined } : x)),
    }, { type: 'undo', text: `בוטל תיקון · ${pname(old.playerId)}`, nightId: old.nightId, playerId: old.playerId });
  };
}

/* ------------------------------------------------------------------ *
 * Nights
 * ------------------------------------------------------------------ */
export function createNight(input: { name: string; date: string; buyIn: Agorot; participants: ID[] }): ID | null {
  if (!canEdit()) return null;
  if (activeNight(state)) { toast('יש כבר ערב פעיל. סגור אותו לפני פתיחת ערב חדש.', { tone: 'warn' }); return null; }
  const night: Night = {
    id: uid('n'), name: input.name.trim() || 'ערב פוקר', date: input.date, buyIn: input.buyIn,
    status: 'active', participants: [...new Set(input.participants)], createdAt: Date.now(),
  };
  commit({ ...state, nights: [...state.nights, night] }, { type: 'night', nightId: night.id, text: `נפתח ערב חדש: ${night.name} · ${night.participants.length} שחקנים` });
  return night.id;
}

export function updateNight(id: ID, patch: Partial<Pick<Night, 'name' | 'date' | 'buyIn'>>) {
  const n = nightById(id);
  if (!n || !canEdit()) return;
  const parts: string[] = [];
  if (patch.name !== undefined && patch.name !== n.name) parts.push(`שם: ${patch.name}`);
  if (patch.date !== undefined && patch.date !== n.date) parts.push(`תאריך: ${patch.date}`);
  if (patch.buyIn !== undefined && patch.buyIn !== n.buyIn) parts.push(`סכום כניסה: ${money(n.buyIn)} ← ${money(patch.buyIn)}`);
  if (!parts.length) return;
  commit({ ...state, nights: state.nights.map(x => (x.id === id ? { ...x, ...patch } : x)) }, {
    type: 'night', nightId: id, text: `עודכנו פרטי הערב — ${parts.join(' · ')}`, late: n.status === 'closed',
  });
}

export function addParticipants(nightId: ID, ids: ID[]) {
  const n = nightById(nightId);
  if (!n || !canEdit()) return;
  const add = ids.filter(id => !n.participants.includes(id));
  if (!add.length) return;
  commit({ ...state, nights: state.nights.map(x => (x.id === nightId ? { ...x, participants: [...x.participants, ...add] } : x)) }, {
    type: 'night', nightId, text: `נוספו לערב: ${add.map(pname).join(', ')}`, late: n.status === 'closed',
  });
}

export function removeParticipant(nightId: ID, playerId: ID): boolean {
  const n = nightById(nightId);
  if (!n || !canEdit()) return false;
  if (entriesFor(state, nightId, playerId).some(e => !e.voided)) {
    toast('לא ניתן להסיר שחקן עם רישומים פעילים. בטל קודם את הרישומים.', { tone: 'warn' });
    return false;
  }
  commit({ ...state, nights: state.nights.map(x => (x.id === nightId ? { ...x, participants: x.participants.filter(p => p !== playerId) } : x)) }, {
    type: 'night', nightId, playerId, text: `הוסר מהערב: ${pname(playerId)}`,
  });
  return true;
}

export function closeNight(id: ID): Undo {
  const n = nightById(id);
  if (!n || n.status === 'closed' || !canEdit()) return;
  commit({ ...state, nights: state.nights.map(x => (x.id === id ? { ...x, status: 'closed', closedAt: Date.now() } : x)) }, {
    type: 'night', nightId: id, text: `הערב נסגר: ${n.name}`,
  });
  return () => reopenNight(id);
}

export function reopenNight(id: ID) {
  const n = nightById(id);
  if (!n || n.status === 'active' || !canEdit()) return;
  const other = activeNight(state);
  if (other && other.id !== id) { toast('יש ערב פעיל אחר. סגור אותו קודם.', { tone: 'warn' }); return; }
  commit({ ...state, nights: state.nights.map(x => (x.id === id ? { ...x, status: 'active', closedAt: undefined } : x)) }, {
    type: 'night', nightId: id, text: `הערב נפתח מחדש: ${n.name}`, late: true,
  });
}

/* ------------------------------------------------------------------ *
 * Players
 * ------------------------------------------------------------------ */
export function addPlayer(input: { name: string; nickname: string; color: number }): ID | null {
  if (!canEdit()) return null;
  const name = input.name.trim();
  if (!name) { toast('יש להזין שם', { tone: 'warn' }); return null; }
  const p: Player = { id: uid('p'), name, nickname: input.nickname.trim(), color: input.color, archived: false, createdAt: Date.now() };
  commit({ ...state, players: [...state.players, p] }, { type: 'player', playerId: p.id, text: `נוסף שחקן למאגר: ${name}` });
  return p.id;
}

export function updatePlayer(id: ID, patch: Partial<Pick<Player, 'name' | 'nickname' | 'color'>>) {
  const p = playerById(id);
  if (!p || !canEdit()) return;
  if (patch.name !== undefined && !patch.name.trim()) { toast('שם לא יכול להיות ריק', { tone: 'warn' }); return; }
  const clean = { ...patch, name: patch.name?.trim() ?? p.name, nickname: patch.nickname?.trim() ?? p.nickname };
  if (clean.name === p.name && clean.nickname === p.nickname && (patch.color ?? p.color) === p.color) return;
  commit({ ...state, players: state.players.map(x => (x.id === id ? { ...x, ...clean } : x)) }, {
    type: 'player', playerId: id, text: `עודכנו פרטי שחקן: ${clean.name}`,
  });
}

export function setArchived(id: ID, archived: boolean): Undo {
  const p = playerById(id);
  if (!p || p.archived === archived || !canEdit()) return;
  commit({ ...state, players: state.players.map(x => (x.id === id ? { ...x, archived } : x)) }, {
    type: 'player', playerId: id, text: archived ? `הועבר לארכיון: ${p.name}` : `הוחזר מהארכיון: ${p.name}`,
  });
  return () => setArchived(id, !archived);
}

/* ------------------------------------------------------------------ *
 * Settings, roles, data
 * ------------------------------------------------------------------ */
export function updateSettings(patch: Partial<Settings>, text: string) {
  if (!canEdit()) return;
  commit({ ...state, settings: { ...state.settings, ...patch } }, { type: 'settings', text });
}

export function regenerateToken() {
  updateSettings({ viewToken: token() }, 'הונפק קישור צפייה חדש — הקישור הקודם בוטל');
}

export function setRole(r: Role) {
  role = r;
  try { sessionStorage.setItem(ROLE_KEY, r); } catch { /* ignore */ }
  emit();
}

export function unlock(pin: string): boolean {
  if (pin !== state.settings.adminPin) return false;
  setRole('admin');
  return true;
}

export function setPreview(p: Preview) { preview = p; emit(); }

export function resetDemo() {
  if (!canEdit()) return;
  const fresh = demoState();
  fresh.rev = state.rev + 1;
  state = fresh;
  write(state);
  try { bc?.postMessage({ tab, rev: state.rev }); } catch { /* ignore */ }
  emit();
}

export function exportJson(): string {
  return JSON.stringify(state, null, 2);
}
