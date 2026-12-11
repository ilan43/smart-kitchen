import type { JSX } from 'preact';

/** Hand-drawn 24px line icon set, stroke 1.75, currentColor. */
const P: Record<string, string> = {
  table: 'M4 12c0-3.3 3.6-6 8-6s8 2.7 8 6-3.6 6-8 6-8-2.7-8-6Z M7.5 12c0-1.7 2-3 4.5-3s4.5 1.3 4.5 3-2 3-4.5 3-4.5-1.3-4.5-3Z',
  players: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M2.5 20c.6-3.3 3.2-5.5 6.5-5.5s5.9 2.2 6.5 5.5 M16 4.2a3.5 3.5 0 0 1 0 6.6 M18 14.8c1.9.8 3.2 2.6 3.5 5.2',
  history: 'M3.5 12a8.5 8.5 0 1 0 2.5-6 M3.5 4v4h4 M12 7.5V12l3 2',
  settings: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  check: 'M5 12.5 10 17l9-10',
  x: 'M6 6l12 12 M18 6 6 18',
  undo: 'M9 14 4 9l5-5 M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  coins: 'M9 10c3.3 0 6-1.1 6-2.5S12.3 5 9 5 3 6.1 3 7.5 5.7 10 9 10Z M3 7.5v4C3 12.9 5.7 14 9 14s6-1.1 6-2.5v-4 M15 11.6c3.1.2 6-.8 6-2.1 M21 9.5v4c0 1.4-2.7 2.5-6 2.5-.7 0-1.4 0-2-.1 M3 11.5v4C3 16.9 5.7 18 9 18s6-1.1 6-2.5',
  share: 'M12 15V4 M8 8l4-4 4 4 M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5',
  chat: 'M4.5 19.5 5.6 16A8 8 0 1 1 8.3 18.6Z M9 10.5h.01 M12 10.5h.01 M15 10.5h.01',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  lock: 'M6.5 11h11v9h-11z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6.5 11h11v9h-11z M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Z M15.5 15.5 20 20',
  archive: 'M4 5h16v4H4z M5.5 9v10h13V9 M10 13h4',
  edit: 'M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4',
  calendar: 'M4.5 6h15v14h-15z M4.5 10h15 M8.5 3.5v4 M15.5 3.5v4',
  chevron: 'M14.5 6 8.5 12l6 6',
  chevronDown: 'M6 9.5l6 6 6-6',
  wifiOff: 'M3 3l18 18 M8.5 16.5a5 5 0 0 1 7 0 M5 12.9a10 10 0 0 1 4.2-2.3 M19 12.9a10 10 0 0 0-3-1.9 M2 9.5a15 15 0 0 1 4.3-2.8 M22 9.5A15 15 0 0 0 11 5.1 M12 20h.01',
  sync: 'M20 11a8 8 0 0 0-14.5-4.5L4 8 M4 4v4h4 M4 13a8 8 0 0 0 14.5 4.5L20 16 M20 20v-4h-4',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  flag: 'M5 21V4 M5 4h12l-2 4 2 4H5',
  alert: 'M12 3.5 22 20H2Z M12 10v4.5 M12 17.5h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 11v5 M12 7.8h.01',
  half: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 3v18',
  ring: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  restore: 'M4 12a8 8 0 1 0 2.3-5.7L4 8.5 M4 4v4.5h4.5',
  door: 'M5 21V4.5L14 3v18 M14 5h5v16 M11 12h.01',
  phone: 'M8 3h8v18H8z M11.5 17.5h1',
  download: 'M12 4v11 M8 11l4 4 4-4 M5 20h14',
  spade: 'M12 3s7 5.3 7 9.6a3.6 3.6 0 0 1-6 2.7c.2 1.6.9 3 2 4.7H9c1.1-1.7 1.8-3.1 2-4.7a3.6 3.6 0 0 1-6-2.7C5 8.3 12 3 12 3Z',
  trash: 'M4.5 7h15 M9.5 7V4.5h5V7 M6.5 7l1 13h9l1-13',
  sort: 'M8 5v14 M4.5 15.5 8 19l3.5-3.5 M16 19V5 M12.5 8.5 16 5l3.5 3.5',
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 22, ...rest }: { name: IconName; size?: number } & JSX.SVGAttributes<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" {...rest}>
      <path d={P[name]} />
    </svg>
  );
}
