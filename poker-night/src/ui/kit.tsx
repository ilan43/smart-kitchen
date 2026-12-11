import { createContext, type ComponentChildren, type JSX } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import type { PayStatus, Player } from '../data/types';
import type { Snap } from '../data/store';
import { money } from '../data/money';
import { Icon, type IconName } from './icons';

export const SnapCtx = createContext<Snap>(null as unknown as Snap);
export const useSnap = () => useContext(SnapCtx);

export const reducedMotion = () => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

/* ---------------- chip palette (player identity) ---------------- */
export const CHIP = [
  { c: '#22272a', ink: '#f3efe6', name: 'אובסידיאן' },
  { c: '#7c2128', ink: '#f8ece6', name: 'בורדו' },
  { c: '#1d6a49', ink: '#eefaf2', name: 'אמרלד' },
  { c: '#24508a', ink: '#eef3fb', name: 'ספיר' },
  { c: '#b8892f', ink: '#1c1407', name: 'זהב' },
  { c: '#5d2c61', ink: '#f7eef8', name: 'שזיף' },
  { c: '#e7dfcb', ink: '#1f1d18', name: 'שנהב' },
  { c: '#2a6f74', ink: '#ecf8f8', name: 'טורקיז' },
];

export function initials(name: string) {
  const w = name.trim().split(/\s+/);
  return ((w[0]?.[0] ?? '') + (w.length > 1 ? w[w.length - 1][0] : '')).replace(/[׳'"]/g, '');
}

export function Avatar({ p, size = 48, status }: { p: Pick<Player, 'name' | 'color'>; size?: number; status?: PayStatus }) {
  const ch = CHIP[p.color % CHIP.length];
  return (
    <span class={`chip-av${status ? ` st-${status}` : ''}`} aria-hidden="true"
      style={{ '--c': ch.c, '--ci': ch.ink, '--s': `${size}px` } as JSX.CSSProperties}>
      <span>{initials(p.name)}</span>
    </span>
  );
}

/* ---------------- payment status ---------------- */
export const STATUS: Record<PayStatus, { label: string; icon: IconName }> = {
  paid: { label: 'שולם', icon: 'check' },
  partial: { label: 'שולם חלקית', icon: 'half' },
  unpaid: { label: 'טרם שולם', icon: 'alert' },
  none: { label: 'ללא כניסות', icon: 'ring' },
};

export function StatusPill({ s, small }: { s: PayStatus; small?: boolean }) {
  return (
    <span class={`pill st-${s}${small ? ' sm' : ''}`}>
      <Icon name={STATUS[s].icon} size={small ? 14 : 16} />
      {STATUS[s].label}
    </span>
  );
}

/* ---------------- numbers ---------------- */
export function useTicker(value: number, ms = 480) {
  const [v, setV] = useState(value);
  const shown = useRef(value);
  useEffect(() => {
    if (ms === 0 || reducedMotion() || shown.current === value) { shown.current = value; setV(value); return; }
    const a = shown.current, t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const cur = Math.round(a + (value - a) * (1 - (1 - k) ** 3));
      shown.current = cur;
      setV(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return v;
}

export function Money({ a, tick, class: cls }: { a: number; tick?: boolean; class?: string }) {
  const v = useTicker(a, tick ? 480 : 0);
  return <bdi class={`num${cls ? ` ${cls}` : ''}`}>{money(v)}</bdi>;
}

export function Num({ n, tick }: { n: number; tick?: boolean }) {
  const v = useTicker(n, tick ? 360 : 0);
  return <bdi class="num">{v.toLocaleString('en-US')}</bdi>;
}

/* ---------------- chip stack (buy-ins) ---------------- */
const STACK = ['#22272a', '#e7dfcb', '#7c2128', '#b8892f'];
export function ChipStack({ n, max = 7, bump = 0 }: { n: number; max?: number; bump?: number }) {
  const shown = Math.min(n, max);
  const h = 18 + Math.max(shown, 1) * 5;
  return (
    <svg class="stack" viewBox={`0 0 44 ${h}`} width="44" height={h} aria-hidden="true">
      {shown === 0 && <ellipse cx="22" cy={h - 8} rx="17" ry="6" fill="none" stroke="currentColor" stroke-dasharray="3 3" opacity=".45" />}
      {Array.from({ length: shown }, (_, i) => {
        const y = h - 9 - i * 5;
        const c = STACK[i % STACK.length];
        const ivory = c === '#e7dfcb';
        return (
          <g key={i === shown - 1 ? `top${bump}` : i} class={i === shown - 1 && bump ? 'drop' : undefined}>
            <ellipse cx="22" cy={y + 2.6} rx="17" ry="6.2" fill={ivory ? '#b9b09a' : '#0c0d0d'} />
            <ellipse cx="22" cy={y} rx="17" ry="6.2" fill={c} />
            <ellipse cx="22" cy={y} rx="17" ry="6.2" fill="none" stroke={ivory ? '#7c2128' : '#efe7d4'} stroke-width="2.2" stroke-dasharray="4.2 6.4" />
            <ellipse cx="22" cy={y} rx="10.5" ry="3.7" fill="none" stroke={ivory ? 'rgba(0,0,0,.25)' : 'rgba(255,240,210,.28)'} stroke-width=".9" />
          </g>
        );
      })}
    </svg>
  );
}

/* ---------------- controls ---------------- */
const last = new Map<string, number>();
/** Ignore repeated taps on the same action within `ms` (prevents double entries). */
export function once(key: string, fn: () => void, ms = 650) {
  const now = Date.now();
  if (now - (last.get(key) ?? 0) < ms) return;
  last.set(key, now);
  fn();
}

export function Segmented<T extends string>({ value, options, onChange, label, size }: {
  value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string; size?: 'sm';
}) {
  return (
    <div class={`seg${size ? ` ${size}` : ''}`} role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button type="button" role="radio" aria-checked={o.v === value} class={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)} key={o.v}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} class="toggle" disabled={disabled} onClick={() => onChange(!on)}>
      <span class="tg-text"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <span class="tg-track"><span class="tg-knob" /></span>
    </button>
  );
}

export function Field({ label, hint, error, children, id, warn }: { label: string; hint?: string; error?: string; children: ComponentChildren; id: string; warn?: boolean }) {
  return (
    <div class={`field${error ? ' bad' : ''}`}>
      <label for={id}>{label}</label>
      {children}
      {error ? <p class="f-err" role="alert">{error}</p> : hint ? <p class={`f-hint${warn ? ' warn' : ''}`}>{hint}</p> : null}
    </div>
  );
}

export function Empty({ art = 'stack', title, text, children }: { art?: 'stack' | 'card' | 'search'; title: string; text?: string; children?: ComponentChildren }) {
  return (
    <div class="empty">
      <div class={`empty-art art-${art}`} aria-hidden="true">
        {art === 'search' ? <Icon name="search" size={34} /> : art === 'card' ? <span class="card-back" /> : <ChipStack n={4} />}
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {children && <div class="empty-acts">{children}</div>}
    </div>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div class="skel-wrap" aria-busy="true" aria-label="טוען נתונים">
      <div class="skel hero-skel" />
      <div class="kpis">{[0, 1, 2, 3].map(i => <div key={i} class="skel kpi-skel" />)}</div>
      <div class="cards">{Array.from({ length: rows }, (_, i) => <div key={i} class="skel card-skel" />)}</div>
    </div>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg class="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id="lg-f" cx="50%" cy="38%" r="65%"><stop offset="0" stop-color="#1d6a49" /><stop offset="1" stop-color="#0a2c1f" /></radialGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="#0d1110" />
      <circle cx="32" cy="32" r="30" fill="none" stroke="#e2c27a" stroke-width="5" stroke-dasharray="9.4 14.16" />
      <circle cx="32" cy="32" r="22.5" fill="url(#lg-f)" stroke="#e2c27a" stroke-width="1.2" />
      <circle cx="32" cy="32" r="19.5" fill="none" stroke="#e2c27a" stroke-opacity=".45" stroke-width=".8" stroke-dasharray="1.6 2.4" />
      <path d="M32 20.5s9 6.8 9 12.3a4.6 4.6 0 0 1-7.7 3.4c.2 2 1.1 3.9 2.6 6H28.1c1.5-2.1 2.4-4 2.6-6A4.6 4.6 0 0 1 23 32.8c0-5.5 9-12.3 9-12.3Z" fill="#e2c27a" />
    </svg>
  );
}
