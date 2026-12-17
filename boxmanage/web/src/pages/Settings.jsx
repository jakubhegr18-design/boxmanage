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
      setMsg('Heslo zm?n?no. Ostatn? p?ihl??en? byla odhl??ena.');
      setCurrentPassword(''); setNewPassword('');
    } catch (err) { setError(err.message); }
  }

  async function changeUsername(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      const u = await api('/api/auth/username', { method: 'PATCH', body: { currentPassword: namePassword, newUsername } });
      await refresh();
      setMsg(`U?ivatelsk? jm?no zm?n?no na "${u.username}".`);
      setNamePassword(''); setNewUsername('');
    } catch (err) { setError(err.message); }
  }

  function saveApiUrl() {
    setApiMsg(''); setApiError('');
    setApiBase(apiUrl);
    setApiMsg('Adresa ulo?ena.');
  }

  async function testApi() {
    setApiMsg(''); setApiError('');
    setTesting(true);
    const prev = getApiBase();
    setApiBase(apiUrl);
    try {
      const me = await api('/api/auth/me');
      setApiMsg(`Spojen? OK ? p?ihl??en jako ${me.username}.`);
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
      setTgMsg('Nastaven? Telegramu ulo?eno.');
    } catch (err) { setTgError(err.message); }
  }

  async function testTelegram() {
    setTgMsg(''); setTgError(''); setTgTesting(true);
    try {
      const r = await api('/api/settings/telegram/test', { method: 'POST' });
      if (r.ok) setTgMsg('Testovac? zpr?va odesl?na.');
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
      setLblMsg('Nastaven? ?t?tku ulo?eno.');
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
      setRkMsg('Obnovovac? kl?? byl vygenerov?n. Vytiskni si ho te? ? znovu se nezobraz?.');
      try {
        const url = await QRCode.toDataURL(r.key, { errorCorrectionLevel: 'M', margin: 1, width: 260 });
        setRkQr(url);
      } catch { setRkQr(''); }
    } catch (err) { setRkError(err.message); }
    finally { setRkBusy(false); }
  }

  async function deactivateRecoveryKey() {
    if (!window.confirm('Deaktivovat obnovovac? kl??? Obnova hesla pak nebude t?mto kl??em mo?n?.')) return;
    setRkMsg(''); setRkError(''); setRkBusy(true);
    try {
      await api('/api/auth/recovery-key', { method: 'DELETE', body: { currentPassword: rkPassword } });
      setRkStatus({ active: false, created_at: null });
      setGeneratedKey(null);
      setRkQr('');
      setRkPassword('');
      setRkMsg('Obnovovac? kl?? byl deaktivov?n.');
    } catch (err) { setRkError(err.message); }
    finally { setRkBusy(false); }
  }

  function printRecoveryKey() {
    if (!generatedKey) return;
    const w = window.open('', '_blank', 'width=900,height=900');
    if (!w) { setRkError('Prohl??e? zablokoval okno tisku. Povol vyskakovac? okna.'); return; }
    const date = new Date(generatedKey.created_at || Date.now()).toLocaleString('cs-CZ');
    const safeUser = String(generatedKey.username || '').replace(/[<>&"]/g, (c) => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
    const safeKey = String(generatedKey.key || '');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>BoxManage ? obnovovac? kl??</title>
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
        <h1>BoxManage ? obnovovac? kl??</h1>
        <p class="sub">Jednor?zov? kl?? pro obnovu zapomenut?ho hesla</p>
        <div class="label">??et</div>
        <div class="user">${safeUser}</div>
        <div class="label">Obnovovac? kl??</div>
        <div class="key">${safeKey}</div>
        <div class="row">
          <div class="qr">${rkQr ? `<img src="${rkQr}" alt="QR" /><div class="cap">QR k?d kl??e</div>` : ''}</div>
          <div class="info">
            <strong>Jak kl?? pou??t:</strong>
            <ol>
              <li>Na p?ihla?ovac? str?nce BoxManage klikni na <strong>Zapomenut? heslo</strong>.</li>
              <li>Zadej u?ivatelsk? jm?no, tento obnovovac? kl?? a nov? heslo.</li>
              <li>Po ?sp??n? zm?n? se tento kl?? <strong>automaticky deaktivuje</strong>.</li>
              <li>P?ihlas se nov?m heslem a vygeneruj si <strong>nov? obnovovac? kl??</strong>.</li>
            </ol>
          </div>
        </div>
        <div class="warn"><strong>D?le?it?:</strong> Uchovej tento list na bezpe?n?m m?st?. Kdokoli s t?mto kl??em m??e zm?nit heslo k ??tu. Kl?? nelze zjistit zp?tn? z aplikace ? zobrazuje se jen p?i vytvo?en?.</div>
        <div class="meta">Vygenerov?no: ${date}</div>
      </div>
      <script>window.onload=function(){window.print();};</script>
      </body></html>`);
    w.document.close();
  }

  return (
    <div>
      <h2>Nastaven?</h2>
      <div className="card">
        <h3>P?ihl??en jako: {user?.username} ({user?.role === 'admin' ? 'admin' : 'u?ivatel'})</h3>
        <form onSubmit={changeUsername}>
          <label className="label">Nov? u?ivatelsk? jm?no</label>
          <input className="input" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} autoComplete="username" placeholder={user?.username} />
          <label className="label">Sou?asn? heslo (pro ov??en?)</label>
          <input className="input" type="password" value={namePassword} onChange={(e) => setNamePassword(e.target.value)} autoComplete="current-password" />
          {error && <div className="alert alert-error">{error}</div>}
          {msg && <div className="alert alert-info">{msg}</div>}
          <button className="btn btn-primary" type="submit">Zm?nit u?ivatelsk? jm?no</button>
        </form>
      </div>
      <div className="card">
        <h3>Zm?nit heslo</h3>
        <form onSubmit={changePassword}>
          <label className="label">Sou?asn? heslo</label>
          <input className="input" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
          <label className="label">Nov? heslo</label>
          <input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
          {error && <div className="alert alert-error">{error}</div>}
          {msg && <div className="alert alert-info">{msg}</div>}
          <button className="btn btn-primary" type="submit">Zm?nit heslo</button>
        </form>
      </div>

      <div className="card">
        <h3>Obnovovac? kl?? (pro zapomenut? heslo)</h3>
        <p className="muted">
          Vygeneruj si jednor?zov? obnovovac? kl?? a vytiskni ho na A4. Kdy? zapomene? heslo,
          na p?ihla?ovac? str?nce zad?? u?ivatelsk? jm?no + tento kl?? + nov? heslo. Po pou?it? se kl??
          deaktivuje a je pot?eba vygenerovat nov?.
        </p>
        <p>
          Stav: {rkStatus.active
            ? <strong style={{ color: 'var(--ok, #1a7f37)' }}>aktivn?</strong>
            : <strong style={{ color: 'var(--muted, #666)' }}>nen? nastaven</strong>}
          {rkStatus.created_at ? <span className="muted"> (vytvo?en {new Date(rkStatus.created_at).toLocaleString('cs-CZ')})</span> : null}
        </p>

        {generatedKey && (
          <div className="recovery-key-box">
            <div className="recovery-key-label">Tv?j obnovovac? kl?? (zobraz? se jen te?):</div>
            <div className="recovery-key-value">{generatedKey.key}</div>
            <div className="row" style={{ marginTop: 10 }}>
              <button type="button" className="btn btn-primary" onClick={printRecoveryKey}>Vytisknout / ulo?it jako PDF (A4)</button>
              <button type="button" className="btn" onClick={() => { navigator.clipboard?.writeText(generatedKey.key); setRkMsg('Kl?? zkop?rov?n do schr?nky.'); }}>Kop?rovat</button>
            </div>
            <p className="muted" style={{ marginTop: 8 }}>Ulo? nebo vytiskni kl??. Po odchodu z t?to str?nky ho u? neuvid??.</p>
          </div>
        )}

        <form onSubmit={generateRecoveryKey} style={{ marginTop: 12 }}>
          <label className="label">Sou?asn? heslo (pro potvrzen?)</label>
          <input className="input" type="password" value={rkPassword} onChange={(e) => setRkPassword(e.target.value)} autoComplete="current-password" placeholder="Zadej sou?asn? heslo" />
          {rkError && <div className="alert alert-error">{rkError}</div>}
          {rkMsg && <div className="alert alert-info">{rkMsg}</div>}
          <div className="row">
            <button className="btn btn-primary" type="submit" disabled={rkBusy}>{rkBusy ? 'Pracuji?' : (rkStatus.active ? 'Vygenerovat nov? kl?? (nahrad? star?)' : 'Vygenerovat obnovovac? kl??')}</button>
            {rkStatus.active && <button type="button" className="btn" onClick={deactivateRecoveryKey} disabled={rkBusy}>Deaktivovat kl??</button>}
          </div>
        </form>
      </div>

      {isNative() && (
        <div className="card">
          <h3>Adresa serveru (mobiln? aplikace)</h3>
          <p className="muted">
            Mobiln? aplikace se k BoxManage p?ipojuje p?es HTTPS (port 8090 add-onu). Zadej adresu ve tvaru https://192.0.2.10:8090.
          </p>
          <input className="input" placeholder="https://192.0.2.10:8090" value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} />
          {apiError && <div className="alert alert-error">{apiError}</div>}
          {apiMsg && <div className="alert alert-info">{apiMsg}</div>}
          <div className="row">
            <button className="btn btn-primary" onClick={saveApiUrl}>Ulo?it</button>
            <button className="btn" onClick={testApi} disabled={testing}>{testing ? 'Testuji?' : 'Otestovat p?ipojen?'}</button>
          </div>
        </div>
      )}

      <div className="card">
        <h3>?t?tek (QR)</h3>
        <p className="muted">
          Co se tiskne na ?t?tek krabice ? pou?ije se pro sta?en? PNG i tisk p?es Bluetooth.
          N?zev a pozici lze m?nit i p?i tisku ?t?tk? na A4.
        </p>
        <form onSubmit={saveLabels}>
          <label className="label-inline" style={{ margin: '8px 0' }}>
            <input type="checkbox" checked={lbl.showName} onChange={(e) => setLbl({ ...lbl, showName: e.target.checked })} />
            Zobrazit n?zev krabice
          </label>
          <label className="label-inline" style={{ margin: '8px 0' }}>
            <input type="checkbox" checked={lbl.showPosition} onChange={(e) => setLbl({ ...lbl, showPosition: e.target.checked })} />
            Zobrazit pozici (nap?. A2)
          </label>
          <label className="label-inline" style={{ margin: '8px 0' }}>
            <input type="checkbox" checked={lbl.showItemQr} onChange={(e) => setLbl({ ...lbl, showItemQr: e.target.checked })} />
            Zobrazit tla??tko QR ?t?tku u polo?ek
          </label>
          {lblError && <div className="alert alert-error">{lblError}</div>}
          {lblMsg && <div className="alert alert-info">{lblMsg}</div>}
          <button className="btn btn-primary" type="submit">Ulo?it</button>
        </form>
      </div>

      {user?.role === 'admin' && (
        <div className="card">
          <h3>Telegram ? upozorn?n? na n?zk? stav</h3>
          <p className="muted">
            Kdy? vybran? polo?ka klesne na nebo pod sv?j limit, po?le se zpr?va do chatu
            (n?zev krabice, pozice, lokace, polo?ka a zb?vaj?c? mno?stv?; p?ilo?? se fotka krabice).
            Limit a zapnut?/vypnut? upozorn?n? se nastavuj? u polo?ky v detailu krabice
            (?Upozor?ovat na n?zk? stav?).
            Token vytvo??? v Telegramu u @BotFather, chat ID je ??slo, kter? ti bot odpov? po startu rozhovoru.
          </p>
          <form onSubmit={saveTelegram}>
            <label className="label">Bot token</label>
            <input
              className="input"
              type="password"
              autoComplete="off"
              placeholder={tg.hasToken ? '?nastaveno (zadej nov? pro zm?nu)' : '123456:ABC-?'}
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
              Odes?lat upozorn?n?
            </label>
            {tgError && <div className="alert alert-error">{tgError}</div>}
            {tgMsg && <div className="alert alert-info">{tgMsg}</div>}
            <div className="row">
              <button className="btn btn-primary" type="submit">Ulo?it</button>
              <button type="button" className="btn" onClick={testTelegram} disabled={tgTesting}>
                {tgTesting ? 'Odes?l?m?' : 'Poslat testovac? zpr?vu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
