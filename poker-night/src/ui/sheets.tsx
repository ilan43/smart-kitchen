import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';

/* A small sheet manager: screens push sheets, one host at the app root renders them
   (outside animated containers, inside the app's context so content stays live). */
export interface SheetDef { id: string; title: string; sub?: string; body: () => VNode | null; size?: 'sm' | 'lg' }
let stack: (SheetDef & { closing?: boolean })[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());

export function openSheet(def: SheetDef) {
  stack = [...stack.filter(s => s.id !== def.id), def];
  emit();
}
export function closeSheet(id?: string) {
  const target = id ?? stack[stack.length - 1]?.id;
  if (!target) return;
  stack = stack.map(s => (s.id === target ? { ...s, closing: true } : s));
  emit();
  setTimeout(() => { stack = stack.filter(s => s.id !== target || !s.closing); emit(); }, 200);
}
export const closeAll = () => { stack.forEach(s => closeSheet(s.id)); };

export function confirmSheet(o: { title: string; text: ComponentChildren; ok: string; tone?: 'danger' | 'gold'; onOk: () => void }) {
  const id = 'confirm';
  openSheet({
    id, title: o.title, size: 'sm',
    body: () => (
      <div class="confirm">
        <div class="confirm-text">{o.text}</div>
        <div class="row-acts">
          <button class="btn ghost" onClick={() => closeSheet(id)}>ביטול</button>
          <button class={`btn ${o.tone === 'danger' ? 'danger' : 'gold'}`} onClick={() => { closeSheet(id); o.onOk(); }}>{o.ok}</button>
        </div>
      </div>
    ),
  });
}

function Sheet({ def, top }: { def: SheetDef & { closing?: boolean }; top: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el;
    first?.focus({ preventScroll: true });
    return () => { try { prev?.focus({ preventScroll: true }); } catch { /* gone */ } };
  }, []);
  useEffect(() => {
    if (!top) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(def.id); }
      if (e.key !== 'Tab' || !ref.current) return;
      const f = ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select,textarea,a[href],[tabindex="0"]');
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [top]);
  return (
    <div class={`sheet-wrap${def.closing ? ' out' : ''}`}>
      <div class="scrim" onClick={() => closeSheet(def.id)} />
      <div class={`sheet${def.size ? ` ${def.size}` : ''}`} role="dialog" aria-modal="true" aria-labelledby={`sh-${def.id}`} tabIndex={-1} ref={ref}>
        <div class="grab" aria-hidden="true" />
        <header class="sheet-head">
          <div>
            <h2 id={`sh-${def.id}`}>{def.title}</h2>
            {def.sub && <p>{def.sub}</p>}
          </div>
          <button class="icon-btn" aria-label="סגירה" onClick={() => closeSheet(def.id)}><Icon name="x" /></button>
        </header>
        <div class="sheet-body">{def.body()}</div>
      </div>
    </div>
  );
}

export function SheetHost() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set(x => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('locked', stack.length > 0);
  });
  return <>{stack.map((d, i) => <Sheet key={d.id} def={d} top={i === stack.length - 1} />)}</>;
}
