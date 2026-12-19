import { curriculumChanges, versionsFor } from '../lib/curriculum';
import type { AppData } from '../lib/curriculum';

/** A short table of the department's courses that changed code, shown under the curriculum. */
export default function CurriculumChanges({ data, dept }: { data: AppData | null; dept: string }) {
  const changes = curriculumChanges(data, dept);
  if (!changes.length) return null;
  const source = versionsFor(data, dept).find(v => v.kaynak)?.kaynak;
  return (
    <section className="changes" aria-labelledby="changes-title">
      <h3 id="changes-title" className="changes-title">Değişen dersler <span>{changes.length}</span></h3>
      <p className="changes-lead">Bu dersleri eski koduyla aldıysan notun yeni dersin satırında sayılır.</p>
      <div className="changes-scroll">
        <table className="changes-table">
          <thead><tr><th>Eski ders</th><th aria-hidden="true" /><th>Yeni ders</th><th>Ders adı</th><th>Dönem</th></tr></thead>
          <tbody>
            {changes.map(c => (
              <tr key={`${c.oldCode}>${c.newCode}`}>
                <td className="changes-old">{c.oldCode}</td>
                <td className="changes-arrow" aria-hidden="true">→</td>
                <td className="changes-new">{c.newCode}{c.kind === 'replaced' && <span className="changes-kind">yerine geçen ders</span>}</td>
                <td>{c.name}</td>
                <td>{c.semester}.</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {source && <p className="changes-source"><a href={source} target="_blank" rel="noreferrer">Bölümün müfredat sayfası ↗</a></p>}
    </section>
  );
}
