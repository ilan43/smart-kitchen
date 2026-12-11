export type Tone = 'ok' | 'warn' | 'info' | 'sync';
export interface Toast { id: number; text: string; tone: Tone; undo?: () => void; ms: number }

let list: Toast[] = [];
let seq = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());

export function toast(text: string, opts: { tone?: Tone; undo?: () => void; ms?: number } = {}) {
  const t: Toast = { id: ++seq, text, tone: opts.tone ?? 'ok', undo: opts.undo, ms: opts.ms ?? (opts.undo ? 6000 : 2600) };
  // newest replaces older ones of the same kind so the stack never grows
  list = [...list.filter(x => x.undo === undefined && x.tone !== t.tone).slice(-1), t];
  emit();
  setTimeout(() => dismiss(t.id), t.ms);
  return t.id;
}

export function dismiss(id: number) {
  const n = list.filter(t => t.id !== id);
  if (n.length !== list.length) { list = n; emit(); }
}

export const getToasts = () => list;
export const onToasts = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export function buzz(ms = 8) {
  try { navigator.vibrate?.(ms); } catch { /* not allowed */ }
}
