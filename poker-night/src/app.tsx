import { Component, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import * as A from './data/store';
import { activeNight } from './data/calc';
import { ago, time } from './data/dates';
import { Logo, SnapCtx } from './ui/kit';
import { Icon, type IconName } from './ui/icons';
import { dismiss, getToasts, onToasts } from './ui/toast';
import { SheetHost, closeAll } from './ui/sheets';
import { openUnlock } from './screens/flows';
import { Game } from './screens/Game';
import { Players } from './screens/Players';
import { History } from './screens/History';
import { Settings } from './screens/Settings';

type Route = 'game' | 'players' | 'history' | 'settings';
const ROUTES: Route[] = ['game', 'players', 'history', 'settings'];

function readRoute(): Route {
  const h = location.hash.replace('#', '');
  if (h === 'view') { A.setRole('viewer'); history.replaceState(null, '', '#game'); return 'game'; }
  return (ROUTES as string[]).includes(h) ? (h as Route) : 'game';
}

export function App() {
  const [snap, setSnap] = useState(A.getSnap());
  const [route, setRoute] = useState<Route>(readRoute);
  useEffect(() => A.subscribe(() => setSnap(A.getSnap())), []);
  useEffect(() => {
    const on = () => { closeAll(); setRoute(readRoute()); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => { document.getElementById('boot')?.remove(); }, []);

  const admin = snap.role === 'admin';
  const live = activeNight(snap.s);
  const offline = !snap.sync.online || snap.preview === 'offline';
  const NAV: { r: Route; label: string; icon: IconName }[] = [
    { r: 'game', label: 'משחק נוכחי', icon: 'table' },
    { r: 'players', label: 'שחקנים', icon: 'players' },
    { r: 'history', label: 'היסטוריה', icon: 'history' },
    { r: 'settings', label: admin ? 'ניהול' : 'מנהל', icon: admin ? 'settings' : 'lock' },
  ];

  return (
    <SnapCtx.Provider value={snap}>
      <Defs />
      <a class="skip" href="#main">דילוג לתוכן</a>
      <div class={`shell${admin ? '' : ' viewer'}`}>
        <nav class="nav" aria-label="ניווט ראשי">
          <a class="brand" href="#game" aria-label="Poker Night — למשחק הנוכחי"><Logo size={40} /><span>Poker<br />Night</span></a>
          <ul>
            {NAV.map(n => (
              <li key={n.r}>
                <a href={`#${n.r}`} class={route === n.r ? 'on' : ''} aria-current={route === n.r ? 'page' : undefined}>
                  <span class="ni"><Icon name={n.icon} size={24} />{n.r === 'game' && live && <i class="dot" aria-label="ערב פעיל" />}</span>
                  <span class="nl">{n.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div class="main-col">
          <header class="top">
            <a class="brand-m" href="#game"><Logo size={32} /><span><b>Poker Night</b><small>{snap.s.settings.groupName}</small></span></a>
            <div class="top-end">
              <span class="tag demo" title="נתונים פיקטיביים בלבד">דמו</span>
              <SyncPill />
              {admin
                ? <button class="role admin" onClick={() => { A.setRole('viewer'); }} title="מעבר לתצוגת שחקן"><Icon name="unlock" size={16} /><span>מנהל</span></button>
                : <button class="role viewer" onClick={openUnlock} title="כניסת מנהל"><Icon name="eye" size={16} /><span>צפייה בלבד</span></button>}
            </div>
          </header>

          {offline && (
            <div class="banner offline" role="status">
              <Icon name="wifiOff" size={18} />
              <span><b>אין חיבור לרשת.</b> הנתונים נכונים לעדכון האחרון ({time(snap.sync.lastSync)}). שינויים נשמרים במכשיר{snap.sync.pending ? ` (${snap.sync.pending} ממתינים)` : ''} ויסונכרנו כשהחיבור יחזור.</span>
              {snap.preview === 'offline' && <button class="link" onClick={() => A.setPreview(null)}>סיום תצוגה</button>}
            </div>
          )}
          {!snap.sync.persisted && (
            <div class="banner warn" role="status"><Icon name="alert" size={18} /><span>הדפדפן חוסם שמירה במכשיר. השינויים יישמרו רק עד רענון הדף.</span></div>
          )}
          {!admin && (
            <div class="banner viewer" role="status"><Icon name="eye" size={18} /><span>מצב צפייה — הנתונים מוצגים לקריאה בלבד.</span>
              <button class="link" onClick={openUnlock}>כניסת מנהל</button></div>
          )}
          {snap.preview && snap.preview !== 'offline' && (
            <div class="banner qa" role="status"><Icon name="eye" size={18} /><span>תצוגת מצב: {({ loading: 'טעינה', error: 'שגיאה', empty: 'אין ערב פעיל' } as const)[snap.preview]}</span>
              <button class="link" onClick={() => A.setPreview(null)}>סיום תצוגה</button></div>
          )}

          <main id="main" tabIndex={-1}>
            <Boundary>
              {snap.preview === 'error' ? <ErrorScreen /> : (
                <div class="route" key={route}>
                  {route === 'game' && <Game />}
                  {route === 'players' && <Players />}
                  {route === 'history' && <History />}
                  {route === 'settings' && <Settings />}
                </div>
              )}
            </Boundary>
          </main>
        </div>
      </div>
      <SheetHost />
      <Toasts />
    </SnapCtx.Provider>
  );
}

function SyncPill() {
  const { sync, preview } = A.getSnap();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 15000); return () => clearInterval(t); }, []);
  const off = !sync.online || preview === 'offline';
  return (
    <span class={`sync ${off ? 'off' : 'on'}`} role="status" title={off ? 'לא מקוון' : `מסונכרן ${ago(sync.lastSync)}`}>
      <i />{off ? 'לא מקוון' : 'מסונכרן'}
    </span>
  );
}

function Toasts() {
  const [, set] = useState(0);
  useEffect(() => onToasts(() => set(x => x + 1)), []);
  const list = getToasts();
  return (
    <div class="toasts" aria-live="polite" aria-atomic="false">
      {list.map(t => (
        <div key={t.id} class={`toast ${t.tone}`} style={{ '--ms': `${t.ms}ms` } as any}>
          <Icon name={t.tone === 'warn' ? 'alert' : t.tone === 'sync' ? 'sync' : t.tone === 'info' ? 'info' : 'check'} size={18} />
          <span>{t.text}</span>
          {t.undo && <button class="undo" onClick={() => { t.undo!(); dismiss(t.id); }}><Icon name="undo" size={16} /> ביטול</button>}
          {t.undo && <i class="ttl" aria-hidden="true" />}
        </div>
      ))}
    </div>
  );
}

function ErrorScreen({ retry }: { retry?: () => void }) {
  return (
    <div class="screen">
      <div class="err panel">
        <span class="err-card" aria-hidden="true" />
        <h1>משהו השתבש בטעינת המסך</h1>
        <p class="lead">הנתונים שלכם שמורים במכשיר ולא נפגעו. נסו לטעון שוב.</p>
        <button class="btn gold xl" onClick={() => { A.setPreview(null); retry?.(); }}><Icon name="sync" /> טעינה מחדש</button>
      </div>
    </div>
  );
}

class Boundary extends Component<{ children: ComponentChildren }, { err: boolean }> {
  state = { err: false };
  componentDidCatch(e: unknown) { console.error(e); this.setState({ err: true }); }
  render() { return this.state.err ? <ErrorScreen retry={() => this.setState({ err: false })} /> : this.props.children; }
}

function Defs() {
  return (
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">
      <defs>
        <filter id="grain" x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox">
          <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7" result="n" />
          <feColorMatrix in="n" type="saturate" values="0" result="g" />
          <feComposite in="g" in2="SourceGraphic" operator="in" />
        </filter>
      </defs>
    </svg>
  );
}
