import { useMemo, useState } from 'preact/hooks';
import { lifetime, activeNight, summarize } from '../data/calc';
import { dateShort } from '../data/dates';
import { Avatar, Empty, Money, Segmented, StatusPill, useSnap } from '../ui/kit';
import { Icon } from '../ui/icons';
import { openNewPlayer, openPlayer } from './flows';

export function Players() {
  const { s, role } = useSnap();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const admin = role === 'admin';
  const showMoney = admin || s.settings.viewer.amounts;
  const tonight = activeNight(s);
  const tonightSum = tonight ? summarize(s, tonight) : null;

  const rows = useMemo(() => s.players.map(p => ({ p, lt: lifetime(s, p.id) })), [s]);
  const counts = { active: rows.filter(r => !r.p.archived).length, archived: rows.filter(r => r.p.archived).length };
  const term = q.trim();
  const list = rows
    .filter(r => (tab === 'archived') === r.p.archived)
    .filter(r => !term || r.p.name.includes(term) || r.p.nickname.includes(term))
    .sort((a, b) => b.lt.nights - a.lt.nights || a.p.name.localeCompare(b.p.name, 'he'));

  return (
    <div class="screen">
      <header class="page-head">
        <div>
          <h1>שחקנים</h1>
          <p class="lead">מאגר קבוע של החבורה — בוחרים ממנו משתתפים לכל ערב, בלי להקליד מחדש.</p>
        </div>
        {admin && <button class="btn gold" onClick={openNewPlayer}><Icon name="plus" /> שחקן חדש</button>}
      </header>

      <div class="toolbar">
        <div class="search grow"><Icon name="search" size={18} />
          <input type="search" aria-label="חיפוש שחקן" placeholder="חיפוש לפי שם או כינוי" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} />
          {q && <button class="icon-btn sm" aria-label="ניקוי חיפוש" onClick={() => setQ('')}><Icon name="x" size={18} /></button>}
        </div>
        <Segmented label="תצוגה" value={tab} onChange={setTab} options={[
          { v: 'active', label: `פעילים ${counts.active}` }, { v: 'archived', label: `ארכיון ${counts.archived}` },
        ]} />
      </div>

      {list.length === 0 ? (
        term ? <Empty art="search" title={`לא נמצא שחקן בשם „${term}"`} text="בדקו את האיות או חפשו לפי כינוי.">
          {admin && <button class="btn gold" onClick={openNewPlayer}><Icon name="plus" /> הוספת שחקן חדש</button>}
        </Empty>
          : <Empty art="card" title={tab === 'archived' ? 'הארכיון ריק' : 'עוד אין שחקנים במאגר'}
            text={tab === 'archived' ? 'שחקנים שתעבירו לארכיון יופיעו כאן, עם כל ההיסטוריה שלהם.' : 'הוסיפו את החברים פעם אחת, ומשם רק בוחרים.'} />
      ) : (
        <ul class="roster">
          {list.map(({ p, lt }, i) => {
            const t = tonightSum?.lines.get(p.id);
            return (
              <li key={p.id} style={{ '--i': i } as any}>
                <button class="r-row" onClick={() => openPlayer(p.id)}>
                  <Avatar p={p} size={48} status={t?.status} />
                  <span class="r-who">
                    <b>{p.name}</b>
                    <small>{p.nickname ? `${p.nickname} · ` : ''}{lt.lastDate ? `אחרון ${dateShort(lt.lastDate)}` : 'טרם שיחק'}{t ? ' · משחק הערב' : ''}</small>
                  </span>
                  <span class="r-stat"><b class="num">{lt.nights}</b><small>ערבים</small></span>
                  <span class="r-stat"><b class="num">{lt.buyins}</b><small>כניסות</small></span>
                  {showMoney && <span class="r-stat wide"><Money a={lt.total} /><small>סה״כ</small></span>}
                  <span class="r-end">
                    {showMoney && lt.owed > 0 ? <span class="debt"><Money a={lt.owed} /> פתוח</span>
                      : t ? <StatusPill s={t.status} small /> : <Icon name="chevron" class="chev" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p class="fine center">העברה לארכיון לא מוחקת היסטוריה. שחקן בארכיון פשוט לא יוצע בבחירת משתתפים.</p>
    </div>
  );
}
