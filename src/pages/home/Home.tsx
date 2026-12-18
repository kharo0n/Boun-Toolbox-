import { Link } from 'react-router-dom';
import SiteNav from '../../components/SiteNav';
import metadata from '../../data/courseMetadata.json';
import { formatUpdated, semesterLabel } from '../../lib/text';
import './Home.css';

type IconName = 'calendar' | 'calculator' | 'grid' | 'clipboard';

const tools: { to: string; title: string; icon: IconName; text: string; tone?: 'pink' }[] = [
  { to: '/planner', title: 'Ders Programı', icon: 'calendar', text: 'Ders ara, çakışmaları gör, LAB/P.S. oturumunu seç.' },
  { to: '/gpa', title: 'GPA Hesaplayıcı', icon: 'calculator', text: 'Notlarını gir; dönem ve genel ortalaman hesaplansın.' },
  { to: '/curriculum', title: 'Curriculum GPA', icon: 'grid', text: 'Seçmelileri müfredattaki yerlerine yerleştir.' },
  { to: '/planner?asistan', title: 'Kayıt Asistanı', icon: 'clipboard', text: 'Planını BUIS Quick Add’e aktar, consent mesajı hazırla.', tone: 'pink' },
];

const steps = [
  { title: 'Programını kur', text: 'Ders Programı’nda dersleri ekle, çakışma ve eksik LAB/P.S. uyarılarını temizle.' },
  { title: 'Planı kopyala', text: 'Kayıt Asistanı’nda bölümünü seç, istersen consent mesajı yaz, “Planı kopyala”ya bas.' },
  { title: 'BUIS’te doldur', text: 'Yer imi veya Tampermonkey ile yardımcıyı aç: “Formu doldur”, sonra Quick Add. Form satırı yetmezse kalanlar kendiliğinden eklenir.' },
];

export default function Home() {
  return <div className="home themed">
    <SiteNav />
    <main className="home-main">
      <h1 className="visually-hidden">BOUN Toolbox</h1>

      <section aria-labelledby="tools-title">
        <div className="home-section-head">
          <h2 id="tools-title">Araçlar · {semesterLabel(metadata.semester)}</h2>
          <span>{metadata.sectionCount.toLocaleString('tr-TR')} şube · {formatUpdated(metadata.fetchedAt)} güncellendi</span>
        </div>
        <div className="home-panel home-tiles">
          {tools.map(tool => <Link key={tool.title} to={tool.to} className={`home-tile${tool.tone === 'pink' ? ' is-pink' : ''}`} title={tool.text}>
            <Icon name={tool.icon} />
            <span className="home-tile-title">{tool.title}</span>
            <span className="home-tile-text">{tool.text}</span>
          </Link>)}
        </div>
      </section>

      <section aria-labelledby="steps-title">
        <div className="home-section-head"><h2 id="steps-title">Kayıt günü üç adım</h2></div>
        <ol className="home-panel home-steps">{steps.map((step, i) => <li key={step.title}>
          <span className="home-step-no" aria-hidden="true">{i + 1}</span>
          <div><h3>{step.title}</h3><p>{step.text}</p></div>
        </li>)}</ol>
      </section>
    </main>

    <footer className="home-footer">
      <p>Ders verisi <a href={metadata.sourceUrl} target="_blank" rel="noreferrer">resmî BUIS ders programından</a> alınır · Son güncelleme {formatUpdated(metadata.fetchedAt)}</p>
      <p>BOUN Toolbox öğrenci projesidir; Boğaziçi Üniversitesi’nin resmî sitesi değildir. Kayıt öncesinde bilgileri BUIS’ten doğrulayın.</p>
    </footer>
  </div>;
}

// Outline icons in the style of BUIS's Font Awesome tiles.
function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, React.ReactNode> = {
    calendar: <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M16 3v4M8 3v4M4 11h16M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h.01M16 18h.01" /></>,
    calculator: <><rect x="4" y="3" width="16" height="18" rx="2" /><rect x="8" y="7" width="8" height="3" rx="1" /><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01M16 17h.01" /></>,
    grid: <><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></>,
    clipboard: <><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" /><rect x="9" y="3" width="6" height="4" rx="1" /><path d="M9 14l2 2 4-4" /></>,
  };
  return <svg className="home-tile-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
