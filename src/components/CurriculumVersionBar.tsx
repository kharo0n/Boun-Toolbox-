import { entryYearOptions, versionForYear, parseEntryYear } from '../lib/curriculum';
import type { CurriculumVersion } from '../lib/curriculum';
import './CurriculumTools.css';

interface Props {
  versions: CurriculumVersion[];
  version: CurriculumVersion | null;
  entryYear: string;
  choice: string;
  setEntryYear: (year: string) => void;
  setChoice: (id: string) => void;
}

const range = (v: CurriculumVersion) =>
  v.girisBaslangic && v.girisBitis ? (v.girisBaslangic === v.girisBitis ? `${v.girisBaslangic} girişliler` : `${v.girisBaslangic}–${v.girisBitis} girişliler`)
    : v.girisBaslangic ? `${v.girisBaslangic} ve sonrası girişliler`
      : v.girisBitis ? `${v.girisBitis} ve öncesi girişliler` : '';

/** Entry year and curriculum edition, shown only for departments whose programme changed over time. */
export default function CurriculumVersionBar({ versions, version, entryYear, choice, setEntryYear, setChoice }: Props) {
  if (versions.length < 2 || !version) return null;
  const automatic = versionForYear(versions, parseEntryYear(entryYear));
  const years = entryYearOptions();
  return (
    <section className="version-bar" aria-label="Müfredat sürümü">
      <div className="version-bar-fields">
        <label>
          <span>Giriş yılı</span>
          <select value={entryYear} onChange={e => setEntryYear(e.target.value)}>
            <option value="">Seç</option>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
            {entryYear && !years.includes(Number(entryYear)) && <option value={entryYear}>{entryYear}</option>}
          </select>
        </label>
        <label>
          <span>Müfredat</span>
          <select value={choice} onChange={e => setChoice(e.target.value)}>
            <option value="">{entryYear ? `Giriş yılına göre: ${automatic?.baslik}` : `En güncel: ${versions[0].baslik}`}</option>
            {versions.map(v => <option key={v.id} value={v.id}>{v.baslik}{range(v) ? ` (${range(v)})` : ''}</option>)}
          </select>
        </label>
      </div>
      <p className="version-bar-note">
        {!entryYear && <><strong>Bu bölümün müfredatı değişti.</strong> Giriş yılını seçersen sana uygun program açılır. </>}
        {version.not && <>{version.not} </>}
        {version.kaynak && <a href={version.kaynak} target="_blank" rel="noreferrer">Resmî program ↗</a>}
      </p>
    </section>
  );
}
