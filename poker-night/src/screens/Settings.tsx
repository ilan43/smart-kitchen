import { useState } from 'preact/hooks';
import type { PayProvider } from '../data/types';
import * as A from '../data/store';
import { ILS, money, parseMoney } from '../data/money';
import { ago } from '../data/dates';
import { Field, Logo, Segmented, Toggle, useSnap } from '../ui/kit';
import { Icon } from '../ui/icons';
import { toast } from '../ui/toast';
import { confirmSheet } from '../ui/sheets';
import { AuditList, copyText, openUnlock } from './flows';
import { installPrompt } from '../pwa';

export function Settings() {
  const { role } = useSnap();
  return role === 'admin' ? <Admin /> : <Locked />;
}

function Locked() {
  return (
    <div class="screen">
      <div class="locked-card panel">
        <Logo size={64} />
        <h1>אזור המנהל</h1>
        <p class="lead">אתם צופים בלוח דרך קישור פרטי. אפשר לראות את מה שהמנהל שיתף, אבל לא לשנות נתונים.</p>
        <button class="btn gold xl" onClick={openUnlock}><Icon name="lock" /> כניסת מנהל</button>
      </div>
    </div>
  );
}

function Admin() {
  const { s, sync } = useSnap();
  const st = s.settings;
  const [group, setGroup] = useState(st.groupName);
  const [url, setUrl] = useState(st.payment.url);
  const [label, setLabel] = useState(st.payment.label);
  const [urlErr, setUrlErr] = useState('');
  const presets = [ILS(30), ILS(50), ILS(100)];
  const [custom, setCustom] = useState(presets.includes(st.defaultBuyIn) ? '' : String(st.defaultBuyIn / 100));
  const [pin, setPin] = useState('');
  const [showAudit, setShowAudit] = useState(12);

  const saveBuyIn = (a: number | null) => {
    if (!a) { toast('סכום לא תקין', { tone: 'warn' }); return; }
    if (a === st.defaultBuyIn) return;
    A.updateSettings({ defaultBuyIn: a }, `סכום כניסה ברירת מחדל: ${money(st.defaultBuyIn)} ← ${money(a)}`);
    toast(`ברירת המחדל עודכנה ל-${money(a)} · תחול על ערבים חדשים`);
  };
  const savePay = (provider: PayProvider, u = url, l = label) => {
    const clean = u.trim();
    if (provider !== 'none' && clean && !/^https:\/\/[^\s]+\.[^\s]+/.test(clean)) { setUrlErr('הקישור צריך להתחיל ב-https://'); return; }
    setUrlErr('');
    const next = { provider, url: clean, label: l.trim() || 'קבוצת התשלום' };
    if (JSON.stringify(next) === JSON.stringify(st.payment)) return;
    A.updateSettings({ payment: next }, `עודכן קישור התשלום (${provider === 'none' ? 'ללא' : provider})`);
    toast('קישור התשלום נשמר');
  };
  const viewLink = `${location.href.split('#')[0]}#view`;

  return (
    <div class="screen settings">
      <header class="page-head">
        <div>
          <h1>ניהול והגדרות</h1>
          <p class="lead">כל שינוי נשמר אוטומטית ומתועד ביומן השינויים.</p>
        </div>
        <span class="saved"><Icon name="check" size={16} /> נשמר {ago(s.savedAt)}</span>
      </header>

      <div class="set-grid">
        <section class="panel" aria-labelledby="s-game">
          <h2 id="s-game"><Icon name="spade" /> הקבוצה והכניסות</h2>
          <Field id="g-name" label="שם הקבוצה">
            <input id="g-name" class="txt" value={group} onInput={e => setGroup((e.target as HTMLInputElement).value)}
              onBlur={() => { if (group.trim() && group.trim() !== st.groupName) { A.updateSettings({ groupName: group.trim() }, `שם הקבוצה: ${group.trim()}`); toast('שם הקבוצה נשמר'); } }} />
          </Field>
          <p class="label">סכום כניסה ברירת מחדל</p>
          <Segmented label="סכום כניסה ברירת מחדל" value={custom ? 'x' : String(st.defaultBuyIn)}
            options={[...presets.map(p => ({ v: String(p), label: money(p) })), { v: 'x', label: 'אחר' }]}
            onChange={v => { if (v === 'x') setCustom(String(st.defaultBuyIn / 100)); else { setCustom(''); saveBuyIn(Number(v)); } }} />
          {custom !== '' && (
            <div class="amount-row inline">
              <div class="money-input"><span>₪</span>
                <input aria-label="סכום כניסה מותאם" inputMode="decimal" dir="ltr" value={custom} onInput={e => setCustom((e.target as HTMLInputElement).value)}
                  onBlur={() => saveBuyIn(parseMoney(custom))} onKeyDown={e => { if (e.key === 'Enter') saveBuyIn(parseMoney(custom)); }} />
              </div>
            </div>
          )}
          <p class="fine">השינוי חל על ערבים חדשים. סכום הכניסה של ערב קיים נשמר כפי שנקבע בפתיחתו.</p>
        </section>

        <section class="panel" aria-labelledby="s-pay">
          <h2 id="s-pay"><Icon name="link" /> קבוצת תשלום</h2>
          <Segmented label="ספק" value={st.payment.provider} onChange={v => savePay(v)} options={[
            { v: 'bit', label: 'Bit' }, { v: 'paybox', label: 'PayBox' }, { v: 'other', label: 'אחר' }, { v: 'none', label: 'ללא' },
          ]} />
          {st.payment.provider !== 'none' && (
            <>
              <Field id="p-url" label="קישור לקבוצה" error={urlErr || undefined} hint="הקישור שהאפליקציה של ספק התשלום מפיקה לקבוצה">
                <input id="p-url" class="txt" dir="ltr" inputMode="url" placeholder="https://" value={url}
                  onInput={e => setUrl((e.target as HTMLInputElement).value)} onBlur={() => savePay(st.payment.provider)} />
              </Field>
              <Field id="p-label" label="שם לתצוגה">
                <input id="p-label" class="txt" value={label} onInput={e => setLabel((e.target as HTMLInputElement).value)} onBlur={() => savePay(st.payment.provider)} />
              </Field>
            </>
          )}
          <p class="fine"><Icon name="info" size={16} /> המערכת רק מפנה לקבוצה. היא לא מחזיקה כספים, לא מבצעת סליקה ולא מאמתת תשלומים. השימוש כפוף לתנאי ספק התשלום ולדין החל.</p>
        </section>

        <section class="panel" aria-labelledby="s-share">
          <h2 id="s-share"><Icon name="eye" /> שיתוף והרשאות</h2>
          <p class="label">קישור צפייה פרטי לשחקנים</p>
          <div class="token">
            <code dir="ltr">v/{st.viewToken}</code>
            <button class="icon-btn" aria-label="העתקת קישור" onClick={async () => toast((await copyText(viewLink)) ? 'הקישור הועתק' : 'ההעתקה נחסמה', { tone: 'info' })}><Icon name="copy" /></button>
          </div>
          <div class="row-acts wrap">
            <a class="btn whatsapp" target="_blank" rel="noopener noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(`♠ ${st.groupName} — לוח הערב (צפייה בלבד):\n${viewLink}`)}`}><Icon name="chat" /> שליחה ב-WhatsApp</a>
            <button class="btn ghost" onClick={() => confirmSheet({
              title: 'הנפקת קישור חדש', ok: 'הנפק קישור חדש', tone: 'gold',
              text: <p>הקישור הנוכחי יפסיק לעבוד, ומי שקיבל אותו יצטרך לקבל את הקישור החדש.</p>,
              onOk: () => { A.regenerateToken(); toast('הונפק קישור חדש. הקודם בוטל.'); },
            })}><Icon name="sync" /> החלפת קישור</button>
          </div>
          <p class="fine">בדמו הקישור פותח מצב צפייה בדפדפן הזה. בגרסה המחוברת כל קישור נושא טוקן חתום מהשרת שאפשר לבטל.</p>
          <p class="label">מה השחקנים רואים</p>
          <Toggle on={st.viewer.amounts} label="סכומים" hint="סכום כולל, תשלומים ויתרות" onChange={v => A.updateSettings({ viewer: { ...st.viewer, amounts: v } }, `הרשאת צפייה בסכומים: ${v ? 'מופעל' : 'כבוי'}`)} />
          <Toggle on={st.viewer.everyone} label="פירוט כל השחקנים" hint="כבוי: רק סיכום כללי" onChange={v => A.updateSettings({ viewer: { ...st.viewer, everyone: v } }, `הרשאת צפייה בפירוט שחקנים: ${v ? 'מופעל' : 'כבוי'}`)} />
          <Toggle on={st.viewer.history} label="היסטוריית ערבים" onChange={v => A.updateSettings({ viewer: { ...st.viewer, history: v } }, `הרשאת צפייה בהיסטוריה: ${v ? 'מופעל' : 'כבוי'}`)} />
          <button class="btn ghost full" onClick={() => { A.setRole('viewer'); location.hash = 'game'; toast('מצב צפייה — כך השחקנים רואים את הלוח', { tone: 'info' }); }}>
            <Icon name="eye" /> תצוגה מקדימה כשחקן
          </button>
          <div class="amount-row inline pin-row">
            <Field id="pin-new" label="קוד מנהל חדש (4 ספרות)">
              <input id="pin-new" class="txt" dir="ltr" inputMode="numeric" maxLength={4} autocomplete="off" value={pin} onInput={e => setPin((e.target as HTMLInputElement).value.replace(/\D/g, ''))} />
            </Field>
            <button class="btn" disabled={pin.length !== 4} onClick={() => { A.updateSettings({ adminPin: pin }, 'קוד המנהל הוחלף'); setPin(''); toast('קוד המנהל עודכן'); }}>עדכון</button>
          </div>
        </section>

        <section class="panel" aria-labelledby="s-data">
          <h2 id="s-data"><Icon name="sync" /> סנכרון ונתונים</h2>
          <ul class="kv">
            <li><span>מצב נתונים</span><b class="tag demo">דמו · נתונים פיקטיביים</b></li>
            <li><span>חיבור</span><b>{sync.online ? 'מחובר' : 'לא מקוון'}</b></li>
            <li><span>שמירה במכשיר</span><b>{sync.persisted ? 'פעילה' : 'לא זמינה בדפדפן הזה'}</b></li>
            <li><span>עדכון אחרון</span><b>{ago(sync.lastSync)}</b></li>
            <li><span>שינויים ממתינים</span><b>{sync.pending}</b></li>
          </ul>
          <p class="fine">פתחו את הדמו בשתי לשוניות: שינוי באחת יופיע מיד בשנייה. בגרסה המחוברת הסנכרון עובר דרך השרת לכל המכשירים.</p>
          <div class="row-acts wrap">
            <button class="btn ghost" onClick={async () => toast((await copyText(A.exportJson())) ? 'כל הנתונים הועתקו כ-JSON' : 'ההעתקה נחסמה', { tone: 'info' })}><Icon name="download" /> ייצוא נתונים</button>
            <button class="btn ghost danger-text" onClick={() => confirmSheet({
              title: 'איפוס נתוני הדמו', ok: 'איפוס', tone: 'danger',
              text: <p>כל השינויים שעשיתם בדמו יימחקו והנתונים הפיקטיביים ייטענו מחדש. נתונים אמיתיים לא מושפעים — הם נשמרים בנפרד.</p>,
              onOk: () => { A.resetDemo(); toast('נתוני הדמו אופסו'); },
            })}><Icon name="restore" /> איפוס דמו</button>
          </div>
        </section>

        <section class="panel span2" aria-labelledby="s-audit">
          <h2 id="s-audit"><Icon name="history" /> יומן שינויים</h2>
          <AuditList items={s.audit.slice(0, showAudit)} />
          {s.audit.length > showAudit && <button class="link" onClick={() => setShowAudit(showAudit + 20)}>הצג עוד</button>}
        </section>

        <section class="panel" aria-labelledby="s-qa">
          <h2 id="s-qa"><Icon name="eye" /> בדיקת מצבי תצוגה</h2>
          <p class="fine">לבדיקת העיצוב בלבד: הצגת המסכים כפי שייראו בטעינה, בשגיאה, בלי נתונים או בלי חיבור.</p>
          <div class="qa">
            {([['loading', 'טעינה'], ['error', 'שגיאה'], ['empty', 'אין ערב'], ['offline', 'לא מקוון']] as const).map(([k, l]) => (
              <button key={k} class="qchip" onClick={() => { A.setPreview(k); location.hash = k === 'offline' ? 'settings' : 'game'; }}>{l}</button>
            ))}
          </div>
        </section>

        <section class="panel" aria-labelledby="s-app">
          <h2 id="s-app"><Icon name="phone" /> התקנה כאפליקציה</h2>
          {installPrompt.available ? (
            <button class="btn gold" onClick={() => installPrompt.prompt()}><Icon name="download" /> התקנה למסך הבית</button>
          ) : (
            <ul class="steps">
              <li><b>iPhone:</b> ב-Safari לחצו שיתוף ← „הוספה למסך הבית".</li>
              <li><b>Android:</b> ב-Chrome פתחו את התפריט ← „התקנת האפליקציה".</li>
            </ul>
          )}
          <p class="fine">נפתח במסך מלא עם אייקון משלו, בלי חנות אפליקציות.</p>
        </section>

        <section class="panel span2 about">
          <Logo size={44} />
          <div>
            <h2>Poker Night · גרסת דמו</h2>
            <p class="fine">מערכת פרטית לתיעוד ערבי פוקר בין חברים: כניסות, רישומים ותשלומים שמסומנים ידנית. המערכת לא מחזיקה כספים, לא מבצעת סליקה ולא מאמתת תשלומים, והשימוש בה באחריות המשתמשים ובכפוף לדין החל. כל השמות והסכומים בדמו פיקטיביים.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
