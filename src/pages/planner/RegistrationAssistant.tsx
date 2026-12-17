import { useEffect, useRef, useState } from 'react';
import metadata from '../../data/courseMetadata.json';
import { planToText, planToJson, duplicateBaseCodes, consentTemplate, consentIssues, helperBookmarklet, CONSENT_MESSAGE_LIMIT } from '../../lib/registration';
import type { RegistrationEntry, RegistrationPlan, StudentProfile, StudentLevel } from '../../lib/registration';
import { displayName, semesterLabel } from '../../lib/text';

/* Registration assistant: turns the planned courses into a BUIS-ready plan, consent messages and the helper bookmark. */
const profileKey = 'boun-toolbox:registration-profile';
const consentKey = `boun-toolbox:consent:${metadata.semester}`;
const departmentNames = [...new Set(metadata.departments.map(d => d.name))].sort((a, b) => a.localeCompare(b));
function readJson<T>(key: string, valid: (value: unknown) => value is T, fallback: T): T {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) || 'null'); return valid(value) ? value : fallback; }
  catch { return fallback; }
}
const isProfile = (value: unknown): value is StudentProfile => !!value && typeof value === 'object' &&
  departmentNames.includes((value as StudentProfile).department) && ['UNDERGRADUATE', 'GRADUATE'].includes((value as StudentProfile).level);
const isMessages = (value: unknown): value is Record<string, string> => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.values(value).every(message => typeof message === 'string');

/** React refuses javascript: URLs in JSX, so the draggable bookmark receives its href after mount. */
function HelperBookmark({ code }: { code: string }) {
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => { link.current?.setAttribute('href', code); }, [code]);
  return <a ref={link} className="ra-bookmark" title="Yer imleri çubuğuna sürükle" onClick={e => e.preventDefault()}>🎓 BUIS Yardımcısı</a>;
}

export default function RegistrationAssistant({ plan, onClose }: { plan: RegistrationPlan; onClose: () => void }) {
  const [copied, setCopied] = useState('');
  const [manualCopy, setManualCopy] = useState<{ label: string; value: string } | null>(null);
  const manualRef = useRef<HTMLTextAreaElement>(null);
  const [method, setMethod] = useState<'bookmark' | 'userscript'>('bookmark');
  const [profile, setProfile] = useState<StudentProfile | null>(() => readJson(profileKey, isProfile, null));
  const [messages, setMessages] = useState<Record<string, string>>(() => readJson(consentKey, isMessages, {}));
  const closeRef = useRef<HTMLButtonElement>(null);
  // The parent passes a new closure on every render; keep it out of the mount effect so focus does not jump.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    try { if (profile) localStorage.setItem(profileKey, JSON.stringify(profile)); else localStorage.removeItem(profileKey); } catch { /* özel mod */ }
  }, [profile]);
  useEffect(() => {
    try { localStorage.setItem(consentKey, JSON.stringify(messages)); } catch { /* özel mod */ }
  }, [messages]);
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', onKey); };
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(''), 4000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const text = planToText(plan);
  const json = planToJson(plan, { messages, student: profile });
  const duplicates = duplicateBaseCodes(plan);
  const issues = consentIssues(plan, messages);
  const helperUrl = `${import.meta.env.BASE_URL}buis-kayit-yardimcisi.user.js`;
  const bookmarklet = helperBookmarklet(new URL(helperUrl, window.location.href).href);
  const consentCount = plan.entries.filter(entry => Object.hasOwn(messages, entry.display)).length;
  const warnings = [...duplicates.map(code => `Aynı dersin birden fazla şubesi seçili: ${code}`), ...plan.warnings, ...issues];
  const setDepartment = (department: string) => setProfile(department ? { department, level: profile?.level || 'UNDERGRADUATE' } : null);
  const setLevel = (level: StudentLevel) => setProfile(profile && { ...profile, level });
  const toggleConsent = (entry: RegistrationEntry) => setMessages(current => {
    const next = { ...current };
    if (Object.hasOwn(next, entry.display)) delete next[entry.display];
    else next[entry.display] = consentTemplate(entry, profile);
    return next;
  });

  const copy = async (value: string, label: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(label); setManualCopy(null); }
    catch { setManualCopy({ label, value }); } // clipboard blocked (in-app browsers, some phones): show the text instead
  };
  useEffect(() => { manualRef.current?.select(); }, [manualCopy]);
  const download = () => {
    const blob = new Blob([json], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `kayit-plani-${plan.semester.replace('/', '-')}.json`;
    link.click(); URL.revokeObjectURL(link.href);
  };

  return <div className="ra-backdrop" onMouseDown={onClose}>
    <div className="ra-panel" role="dialog" aria-modal="true" aria-labelledby="ra-title" onMouseDown={e => e.stopPropagation()}>
      <header className="ra-head">
        <div>
          <h2 id="ra-title">🎓 Kayıt Asistanı</h2>
          <p>{semesterLabel(plan.semester)} · {plan.entries.length} ders · BUIS Quick Add için plan</p>
        </div>
        <button ref={closeRef} className="ra-close" onClick={onClose} aria-label="Kapat">×</button>
      </header>

      {!plan.entries.length && <p className="ra-body cp-muted">Henüz ders seçmedin. Programını oluşturduktan sonra buraya dön.</p>}

      {plan.entries.length > 0 && <div className="ra-body">
        <section className="ra-step">
          <h3><span className="ra-no">1</span> Planını kontrol et</h3>
          <div className="ra-profile">
            <label>Bölümün
              <select value={profile?.department || ''} onChange={e => setDepartment(e.target.value)}>
                <option value="">Seçilmedi</option>
                {departmentNames.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label>Düzey
              <select value={profile?.level || 'UNDERGRADUATE'} disabled={!profile} onChange={e => setLevel(e.target.value as StudentLevel)}>
                <option value="UNDERGRADUATE">Lisans</option>
                <option value="GRADUATE">Lisansüstü</option>
              </select>
            </label>
          </div>
          <p className="ra-note">Bölümünü seçersen BUIS’teki yardımcı her ders için “consent gerekiyor / boş yer var / dolu” der.</p>

          <ul className="ra-list">{plan.entries.map(entry => {
            const marked = Object.hasOwn(messages, entry.display);
            return <li key={entry.display} className={marked ? 'is-open' : ''}>
              <div className="ra-entry">
                <div className="ra-entry-main">
                  <span className="cp-code">{entry.display}</span>
                  <span className="cp-name">{displayName(entry.name)}</span>
                  {(entry.sessions.length > 0 || entry.missingSessions.length > 0) && <small>
                    {entry.sessions.join(' · ')}
                    {entry.missingSessions.length > 0 && <span className="badge badge-warn">{entry.missingSessions.join('/')} seçilmedi</span>}
                  </small>}
                </div>
                <button type="button" className={`btn btn-sm ${marked ? 'btn-quiet' : 'btn-secondary'}`} aria-expanded={marked} onClick={() => toggleConsent(entry)}>
                  {marked ? 'Consent mesajını kaldır' : '✉️ Consent mesajı'}
                </button>
              </div>
              {marked && <textarea className="ra-consent" rows={6} maxLength={CONSENT_MESSAGE_LIMIT} value={messages[entry.display]}
                aria-label={`${entry.display} consent mesajı`} onChange={e => setMessages(current => ({ ...current, [entry.display]: e.target.value }))} />}
            </li>;
          })}</ul>
          {consentCount > 0 && <p className="ra-note">Şablonu kendine göre düzenle: neden bu dersi istediğini ve adını ekle. Kısa “consent pls” yerine düzgün bir istek yazman tavsiye ediliyor.</p>}
          {warnings.map(warning => <p key={warning} className="ra-warn">⚠️ {warning}</p>)}
        </section>

        <section className="ra-step">
          <h3><span className="ra-no">2</span> Planı kopyala</h3>
          <div className="ra-copy">
            <button className="btn btn-primary btn-lg" onClick={() => void copy(json, 'Plan kopyalandı. BUIS’teki yardımcı paneline yapıştır.')}>📋 Planı kopyala</button>
            <button className="btn btn-secondary" onClick={() => void copy(text, 'Ders listesi kopyalandı.')}>Düz liste</button>
            <button className="btn btn-secondary" onClick={download}>JSON indir</button>
          </div>
          <p className="ra-note">Plan {[`${plan.entries.length} dersi`, profile && 'bölümünü', consentCount > 0 && `${consentCount} consent mesajını`, 'dönemi'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' ve $1')} taşır.</p>
          {manualCopy && <div className="ra-manual">
            <p>Tarayıcı panoya erişime izin vermedi. Metin seçili; <kbd>Ctrl/Cmd</kbd>+<kbd>C</kbd> ile kopyala.</p>
            <textarea ref={manualRef} readOnly rows={5} value={manualCopy.value} aria-label="Kopyalanacak metin" onFocus={e => e.currentTarget.select()} />
            <button className="btn btn-sm btn-quiet" onClick={() => setManualCopy(null)}>Kapat</button>
          </div>}
        </section>

        <section className="ra-step">
          <h3><span className="ra-no">3</span> BUIS’te yardımcıyı aç</h3>
          <div className="ra-seg" role="tablist" aria-label="Kurulum yolu">
            <button role="tab" aria-selected={method === 'bookmark'} className={method === 'bookmark' ? 'is-active' : ''} onClick={() => setMethod('bookmark')}>Yer imi · eklentisiz</button>
            <button role="tab" aria-selected={method === 'userscript'} className={method === 'userscript' ? 'is-active' : ''} onClick={() => setMethod('userscript')}>Tampermonkey</button>
          </div>
          {method === 'bookmark' ? <div className="ra-method">
            <ol>
              <li>Bu düğmeyi yer imleri çubuğuna <strong>sürükle</strong> (çubuk gizliyse Ctrl/Cmd+Shift+B):
                <div className="ra-bookmark-row"><HelperBookmark code={bookmarklet} />
                  <button className="btn btn-sm btn-quiet" onClick={() => void copy(bookmarklet, 'Yer imi kodu kopyalandı. Yeni yer imi ekleyip adres alanına yapıştır.')}>Sürükleyemiyorum, kodu kopyala</button></div>
              </li>
              <li>BUIS’te ekran açıkken yer imine bas; sağ üstte panel açılır.</li>
              <li>Quick Add turlarında yardımcı kendini yeniden yükler; başka bir sayfaya geçersen yer imine yeniden bas. Planın saklı kalır.</li>
            </ol>
            <p className="ra-note">Yer imi bilgisayardaki Chrome, Edge, Firefox ve Safari içindir; kaydı telefondan değil bilgisayardan yapman daha rahat olur.</p>
          </div> : <div className="ra-method">
            <ol>
              <li>Tarayıcına Tampermonkey veya Violentmonkey eklentisini kur.</li>
              <li><a href={helperUrl} target="_blank" rel="noreferrer">Kayıt yardımcısı script’ini</a> aç ve “Yükle”ye bas (1.4.1, kendini günceller).</li>
              <li>Chrome’da panel çıkmazsa eklentinin ayrıntılarından “Kullanıcı komut dosyalarına izin ver”i aç.</li>
            </ol>
          </div>}
        </section>

        <section className="ra-step">
          <h3><span className="ra-no">4</span> Kayıt günü</h3>
          <ol className="ra-day">
            <li><strong>Hemen şimdi:</strong> panele planı yapıştır. Kayıt açılmadan, giriş sayfasında da olur. <em>Kontenjan kontrol</em> consent ve boş yeri gösterir.</li>
            <li><strong>Kayıt açılınca:</strong> Course List Preparation’da <em>Formu doldur</em>, sonra BUIS’in <em>Quick Add</em> düğmesi. Ekrandaki 7 satırı aşan dersler sayfa yenilenince <em>kendiliğinden</em> eklenir; her ders en fazla bir kez gönderilir, BUIS hata yazarsa durur.</li>
            <li><strong>Consent:</strong> Consent Requests ekranında panelden dersin düğmesine bas; ders seçilir, mesajın yazılır, <em>göndermeyi sen yaparsın</em>. Onay 24 saat geçerli.</li>
            <li><strong>Son:</strong> sonucu BUIS’ten kontrol et, danışman onayı için <em>Send to Approval</em>.</li>
          </ol>
          <p className="ra-note">
            <a href={`${import.meta.env.BASE_URL}buis-helper-demo.html`} target="_blank" rel="noreferrer">8 dersi eklemeyi dene ↗</a> ·{' '}
            <a href={`${import.meta.env.BASE_URL}buis-consent-demo.html`} target="_blank" rel="noreferrer">Consent’i dene ↗</a> ·
            Yardımcı canlı BUIS formunda henüz denenmedi; tanımazsa panelden “Form raporu” al. Şifre toplamaz, istek yalnız kendi BUIS oturumundan gider.
          </p>
        </section>
      </div>}

      {copied && <div className="ra-toast" role="status">{copied}</div>}
    </div>
  </div>;
}
