import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useAuth } from '../auth';
import { api, getApiBase, setApiBase, setToken } from '../api';
import { isNative } from '../ble/backend';

export default function Settings() {
  const { user, refresh } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [namePassword, setNamePassword] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [apiUrl, setApiUrl] = useState(getApiBase());
  const [apiMsg, setApiMsg] = useState('');
  const [apiError, setApiError] = useState('');
  const [testing, setTesting] = useState(false);
  const [tg, setTg] = useState({ enabled: false, chatId: '', token: '', hasToken: false });
  const [tgMsg, setTgMsg] = useState('');
  const [tgError, setTgError] = useState('');
  const [tgTesting, setTgTesting] = useState(false);
  const [lbl, setLbl] = useState({ showName: true, showPosition: true, showItemQr: true });
  const [lblMsg, setLblMsg] = useState('');
  const [lblError, setLblError] = useState('');

  // Recovery key
  const [rkStatus, setRkStatus] = useState({ active: false, created_at: null });
  const [rkPassword, setRkPassword] = useState('');
  const [rkMsg, setRkMsg] = useState('');
  const [rkError, setRkError] = useState('');
  const [rkBusy, setRkBusy] = useState(false);
  const [generatedKey, setGeneratedKey] = useState(null); // { key, created_at, username }
  const [rkQr, setRkQr] = useState('');

  useEffect(() => {
    api('/api/settings').then((s) => {
      setTg({ enabled: s.telegram.enabled, chatId: s.telegram.chatId, token: '', hasToken: s.telegram.hasToken });
      setLbl({ showName: s.labels.showName, showPosition: s.labels.showPosition, showItemQr: s.labels.showItemQr });
    }).catch(() => {});
    api('/api/auth/recovery-key').then(setRkStatus).catch(() => {});
  }, []);

  async function changePassword(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      const r = await api('/api/auth/password', { method: 'PATCH', body: { currentPassword, newPassword } });
      if (r.token) setToken(r.token);
      setMsg('Heslo změněno. Ostatní přihlášení byla odhlášena.');
      setCurrentPassword(''); setNewPassword('');
    } catch (err) { setError(err.message); }
  }

  async function changeUsername(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      const u = await api('/api/auth/username', { method: 'PATCH', body: { currentPassword: namePassword, newUsername } });
      await refresh();
      setMsg(`Uživatelské jméno změněno na "${u.username}".`);
      setNamePassword(''); setNewUsername('');
    } catch (err) { setError(err.message); }
  }

  function saveApiUrl() {
    setApiMsg(''); setApiError('');
    setApiBase(apiUrl);
    setApiMsg('Adresa uložena.');
  }

  async function testApi() {
    setApiMsg(''); setApiError('');
    setTesting(true);
    const prev = getApiBase();
    setApiBase(apiUrl);
    try {
      const me = await api('/api/auth/me');
      setApiMsg(`Spojení OK — přihlášen jako ${me.username}.`);
    } catch (err) {
      setApiError(err.message);
    } finally {
      setApiBase(prev);
      setTesting(false);
    }
  }

  async function saveTelegram(e) {
    e.preventDefault();
    setTgMsg(''); setTgError('');
    try {
      const s = await api('/api/settings/telegram', {
        method: 'PUT',
        body: { enabled: tg.enabled, chatId: tg.chatId, token: tg.token },
      });
      setTg({ ...s.telegram, token: '' });
      setTgMsg('Nastavení Telegramu uloženo.');
    } catch (err) { setTgError(err.message); }
  }

  async function testTelegram() {
    setTgMsg(''); setTgError(''); setTgTesting(true);
    try {
      const r = await api('/api/settings/telegram/test', { method: 'POST' });
      if (r.ok) setTgMsg('Testovací zpráva odeslána.');
      else setTgError(r.error || 'Test selhal.');
    } catch (err) { setTgError(err.message); }
    finally { setTgTesting(false); }
  }

  async function saveLabels(e) {
    e.preventDefault();
    setLblMsg(''); setLblError('');
    try {
      const s = await api('/api/settings/labels', { method: 'PUT', body: lbl });
      setLbl(s.labels);
      setLblMsg('Nastavení štítku uloženo.');
    } catch (err) { setLblError(err.message); }
  }

  async function generateRecoveryKey(e) {
    e.preventDefault();
    setRkMsg(''); setRkError(''); setRkBusy(true);
    try {
      const r = await api('/api/auth/recovery-key', { method: 'POST', body: { currentPassword: rkPassword } });
      setGeneratedKey(r);
      setRkStatus({ active: true, created_at: r.created_at });
      setRkPassword('');
      setRkMsg('Obnovovací klíč byl vygenerován. Vytiskni si ho teď – znovu se nezobrazí.');
      try {
        const url = await QRCode.toDataURL(r.key, { errorCorrectionLevel: 'M', margin: 1, width: 260 });
        setRkQr(url);
      } catch { setRkQr(''); }
    } catch (err) { setRkError(err.message); }
    finally { setRkBusy(false); }
  }

  async function deactivateRecoveryKey() {
    if (!window.confirm('Deaktivovat obnovovací klíč? Obnova hesla pak nebude tímto klíčem možná.')) return;
    setRkMsg(''); setRkError(''); setRkBusy(true);
    try {
      await api('/api/auth/recovery-key', { method: 'DELETE', body: { currentPassword: rkPassword } });
      setRkStatus({ active: false, created_at: null });
      setGeneratedKey(null);
      setRkQr('');
      setRkPassword('');
      setRkMsg('Obnovovací klíč byl deaktivován.');
    } catch (err) { setRkError(err.message); }
    finally { setRkBusy(false); }
  }

  function printRecoveryKey() {
    if (!generatedKey) return;
    const w = window.open('', '_blank', 'width=900,height=900');
    if (!w) { setRkError('Prohlížeč zablokoval okno tisku. Povol vyskakovací okna.'); return; }
    const date = new Date(generatedKey.created_at || Date.now()).toLocaleString('cs-CZ');
    const safeUser = String(generatedKey.username || '').replace(/[<>&"]/g, (c) => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
    const safeKey = String(generatedKey.key || '');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>BoxManage – obnovovací klíč</title>
      <style>
        body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0;padding:24mm;}
        .sheet{max-width:170mm;margin:0 auto;border:2px solid #111;border-radius:10px;padding:18mm 16mm;}
        h1{margin:0 0 4mm;font-size:24pt;}
        .sub{color:#444;margin:0 0 10mm;font-size:11pt;}
        .label{font-size:9pt;color:#555;text-transform:uppercase;letter-spacing:.08em;margin-bottom:2mm;}
        .user{font-size:18pt;font-weight:700;margin:0 0 8mm;}
        .key{font-size:20pt;font-weight:800;letter-spacing:.08em;font-family:Consolas,'Courier New',monospace;
             padding:10mm 6mm;border:2px dashed #333;border-radius:8px;text-align:center;margin:0 0 8mm;word-break:break-all;}
        .row{display:flex;gap:10mm;align-items:flex-start;}
        .qr{flex:0 0 auto;text-align:center;}
        .qr img{width:52mm;height:52mm;display:block;border:1px solid #ccc;}
        .qr .cap{font-size:8pt;color:#555;margin-top:2mm;}
        .info{flex:1;font-size:10.5pt;line-height:1.55;}
        .info ol{margin:2mm 0 0 5mm;padding:0;}
        .warn{margin-top:8mm;padding:4mm 5mm;background:#fff8e1;border:1px solid #e6c200;border-radius:6px;font-size:10pt;}
        .meta{margin-top:8mm;font-size:9pt;color:#666;}
        @media print{body{padding:0;}.sheet{border-width:1.5px;}}
      </style></head><body>
      <div class="sheet">
        <h1>BoxManage – obnovovací klíč</h1>
        <p class="sub">Jednorázový klíč pro obnovu zapomenutého hesla</p>
        <div class="label">Účet</div>
        <div class="user">${safeUser}</div>
        <div class="label">Obnovovací klíč</div>
        <div class="key">${safeKey}</div>
        <div class="row">
          <div class="qr">${rkQr ? `<img src="${rkQr}" alt="QR" /><div class="cap">QR kód klíče</div>` : ''}</div>
          <div class="info">
            <strong>Jak klíč použít:</strong>
            <ol>
              <li>Na přihlašovací stránce BoxManage klikni na <strong>Zapomenuté heslo</strong>.</li>
              <li>Zadej uživatelské jméno, tento obnovovací klíč a nové heslo.</li>
              <li>Po úspěšné změně se tento klíč <strong>automaticky deaktivuje</strong>.</li>
              <li>Přihlas se novým heslem a vygeneruj si <strong>nový obnovovací klíč</strong>.</li>
            </ol>
          </div>
        </div>
        <div class="warn"><strong>Důležité:</strong> Uchovej tento list na bezpečném místě. Kdokoli s tímto klíčem může změnit heslo k účtu. Klíč nelze zjistit zpět z aplikace – zobrazuje se jen při vytvoření.</div>
        <div class="meta">Vygenerováno: ${date}</div>
      </div>
      <script>window.onload=function(){window.print();};</script>
      </body></html>`);
    w.document.close();
  }

  return (
    <div>
      <h2>Nastavení</h2>
      <div className="card">
        <h3>Přihlášen jako: {user?.username} ({user?.role === 'admin' ? 'admin' : 'uživatel'})</h3>
        <form onSubmit={changeUsername}>
          <label className="label">Nové uživatelské jméno</label>
          <input className="input" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} autoComplete="username" placeholder={user?.username} />
          <label className="label">Současné heslo (pro ověření)</label>
          <input className="input" type="password" value={namePassword} onChange={(e) => setNamePassword(e.target.value)} autoComplete="current-password" />
          {error && <div className="alert alert-error">{error}</div>}
          {msg && <div className="alert alert-info">{msg}</div>}
          <button className="btn btn-primary" type="submit">Změnit uživatelské jméno</button>
        </form>
      </div>
      <div className="card">
        <h3>Změnit heslo</h3>
        <form onSubmit={changePassword}>
          <label className="label">Současné heslo</label>
          <input className="input" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
          <label className="label">Nové heslo</label>
          <input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
          {error && <div className="alert alert-error">{error}</div>}
          {msg && <div className="alert alert-info">{msg}</div>}
          <button className="btn btn-primary" type="submit">Změnit heslo</button>
        </form>
      </div>

      <div className="card">
        <h3>Obnovovací klíč (pro zapomenuté heslo)</h3>
        <p className="muted">
          Vygeneruj si jednorázový obnovovací klíč a vytiskni ho na A4. Když zapomeneš heslo,
          na přihlašovací stránce zadej uživatelské jméno + tento klíč + nové heslo. Po použití se klíč
          deaktivuje a je potřeba vygenerovat nový.
        </p>
        <p>
          Stav: {rkStatus.active
            ? <strong style={{ color: 'var(--ok, #1a7f37)' }}>aktivní</strong>
            : <strong style={{ color: 'var(--muted, #666)' }}>není nastaven</strong>}
          {rkStatus.created_at ? <span className="muted"> (vytvořen {new Date(rkStatus.created_at).toLocaleString('cs-CZ')})</span> : null}
        </p>

        {generatedKey && (
          <div className="recovery-key-box">
            <div className="recovery-key-label">Tvůj obnovovací klíč (zobrazí se jen teď):</div>
            <div className="recovery-key-value">{generatedKey.key}</div>
            <div className="row" style={{ marginTop: 10 }}>
              <button type="button" className="btn btn-primary" onClick={printRecoveryKey}>Vytisknout / uložit jako PDF (A4)</button>
              <button type="button" className="btn" onClick={() => { navigator.clipboard?.writeText(generatedKey.key); setRkMsg('Klíč zkopírován do schránky.'); }}>Kopírovat</button>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>Ulož nebo vytiskni klíč. Po odchodu z této stránky ho už neuvidíš.</p>
          </div>
        )}

        <form onSubmit={generateRecoveryKey} style={{ marginTop: 12 }}>
          <label className="label">Současné heslo (pro potvrzení)</label>
          <input className="input" type="password" value={rkPassword} onChange={(e) => setRkPassword(e.target.value)} autoComplete="current-password" placeholder="Zadej současné heslo" />
          {rkError && <div className="alert alert-error">{rkError}</div>}
          {rkMsg && <div className="alert alert-info">{rkMsg}</div>}
          <div className="row">
            <button className="btn btn-primary" type="submit" disabled={rkBusy}>{rkBusy ? 'Pracuji…' : (rkStatus.active ? 'Vygenerovat nový klíč (nahradí starý)' : 'Vygenerovat obnovovací klíč')}</button>
            {rkStatus.active && <button type="button" className="btn" onClick={deactivateRecoveryKey} disabled={rkBusy}>Deaktivovat klíč</button>}
          </div>
        </form>
      </div>

      {isNative() && (
        <div className="card">
          <h3>Adresa serveru (mobilní aplikace)</h3>
          <p className="muted">
            Mobilní aplikace se k BoxManage připojuje přes HTTPS (port 8090 add-onu). Zadej adresu ve tvaru https://192.0.2.10:8090.
          </p>
          <input className="input" placeholder="https://192.0.2.10:8090" value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} />
          {apiError && <div className="alert alert-error">{apiError}</div>}
          {apiMsg && <div className="alert alert-info">{apiMsg}</div>}
          <div className="row">
            <button className="btn btn-primary" onClick={saveApiUrl}>Uložit</button>
            <button className="btn" onClick={testApi} disabled={testing}>{testing ? 'Testuji…' : 'Otestovat připojení'}</button>
          </div>
        </div>
      )}

      <div className="card">
        <h3>Štítek (QR)</h3>
        <p className="muted">
          Co se tiskne na štítek krabice — použije se pro stažení PNG i tisk přes Bluetooth.
          Název a pozici lze měnit i při tisku štítků na A4.
        </p>
        <form onSubmit={saveLabels}>
          <label className="label-inline" style={{ margin: '8px 0' }}>
            <input type="checkbox" checked={lbl.showName} onChange={(e) => setLbl({ ...lbl, showName: e.target.checked })} />
            Zobrazit název krabice
          </label>
          <label className="label-inline" style={{ margin: '8px 0' }}>
            <input type="checkbox" checked={lbl.showPosition} onChange={(e) => setLbl({ ...lbl, showPosition: e.target.checked })} />
            Zobrazit pozici (např. A2)
          </label>
          <label className="label-inline" style={{ margin: '8px 0' }}>
            <input type="checkbox" checked={lbl.showItemQr} onChange={(e) => setLbl({ ...lbl, showItemQr: e.target.checked })} />
            Zobrazit tlačítko QR štítku u položek
          </label>
          {lblError && <div className="alert alert-error">{lblError}</div>}
          {lblMsg && <div className="alert alert-info">{lblMsg}</div>}
          <button className="btn btn-primary" type="submit">Uložit</button>
        </form>
      </div>

      {user?.role === 'admin' && (
        <div className="card">
          <h3>Telegram — upozornění na nízký stav</h3>
          <p className="muted">
            Když vybraná položka klesne na nebo pod svůj limit, pošle se zpráva do chatu
            (název krabice, pozice, lokace, položka a zbývající množství; přiloží se fotka krabice).
            Limit a zapnutí/vypnutí upozornění se nastavují u položky v detailu krabice
            („Upozorňovat na nízký stav“).
            Token vytvoříš v Telegramu u @BotFather, chat ID je číslo, které ti bot odpoví po startu rozhovoru.
          </p>
          <form onSubmit={saveTelegram}>
            <label className="label">Bot token</label>
            <input
              className="input"
              type="password"
              autoComplete="off"
              placeholder={tg.hasToken ? '…nastaveno (zadej nový pro změnu)' : '123456:ABC-…'}
              value={tg.token}
              onChange={(e) => setTg({ ...tg, token: e.target.value })}
            />
            <label className="label">Chat ID</label>
            <input
              className="input"
              placeholder="123456789"
              value={tg.chatId}
              onChange={(e) => setTg({ ...tg, chatId: e.target.value.replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, '-') })}
            />
            <label className="label-inline" style={{ margin: '12px 0' }}>
              <input
                type="checkbox"
                checked={tg.enabled}
                onChange={(e) => setTg({ ...tg, enabled: e.target.checked })}
              />
              Odesílat upozornění
            </label>
            {tgError && <div className="alert alert-error">{tgError}</div>}
            {tgMsg && <div className="alert alert-info">{tgMsg}</div>}
            <div className="row">
              <button className="btn btn-primary" type="submit">Uložit</button>
              <button type="button" className="btn" onClick={testTelegram} disabled={tgTesting}>
                {tgTesting ? 'Odesílám…' : 'Poslat testovací zprávu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
