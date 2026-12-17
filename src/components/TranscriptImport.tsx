import { useMemo, useState } from 'react';
import type { ClipboardEvent } from 'react';
import { departmentName, resolveCurriculum, versionsFor } from '../lib/curriculum';
import type { AppData } from '../lib/curriculum';
import {
  useAssignments, useCourseEdits, useCoursePool, useElectives, useEntryYear, useGrades, useOldGrades, useRepeatMode, useVersionChoice,
} from '../lib/gradeStorage';
import type { Course } from '../lib/gradeStorage';
import { departmentId, parseTranscript, planImport } from '../lib/transcript';
import type { ImportPlan } from '../lib/transcript';
import { displayName } from '../lib/text';
import './CurriculumTools.css';

const RECORDS_URL = 'https://registration.bogazici.edu.tr/scripts/stuinfar.asp';
const points: Record<string, number> = { AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FF: 0 };
const extraId = (code: string) => `elective-buis-${code.replace(/\s+/g, '').toLowerCase()}`;
const poolId = (code: string) => `pool-buis-${code.replace(/\s+/g, '').toLowerCase()}`;

/** Copied table HTML → one tab-separated line per innermost row, so cells never run together. */
function tableText(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const rows = [...doc.querySelectorAll('tr')].filter(row => !row.querySelector('table'));
  if (!rows.length) return '';
  return rows.map(row => [...row.children].map(cell => (cell.textContent ?? '').replace(/\s+/g, ' ').trim()).join('\t')).join('\n');
}

interface Row {
  key: string;
  code: string;
  name: string;
  grade: string;
  previousGrade?: string;
  credits: number;
  semester: number;
  kind: 'matched' | 'renamed' | 'slot' | 'extra';
  rowCode?: string;
}

function previewRows(plan: ImportPlan, semesters: Course[][]): Row[] {
  const where = new Map<string, { semester: number; course: Course }>();
  semesters.forEach((list, semester) => list.forEach(course => where.set(course.id, { semester, course })));
  const rows: Row[] = [
    ...plan.matched.map(m => {
      const row = where.get(m.courseId);
      const renamed = m.code.replace(/\s+/g, '') !== m.rowCode.replace(/\s+/g, '') && row?.course.type !== 'select';
      return {
        key: m.courseId, code: m.code, name: m.name, grade: m.grade, previousGrade: m.previousGrade,
        credits: row?.course.credits ?? 0, semester: row?.semester ?? 0, kind: renamed ? 'renamed' as const : 'matched' as const, rowCode: m.rowCode,
      };
    }),
    ...plan.slots.map(s => ({ key: s.courseId, code: s.code, name: s.name, grade: s.grade, credits: s.credits, semester: where.get(s.courseId)?.semester ?? 0, kind: 'slot' as const })),
    ...plan.extras.map(e => ({ key: `extra-${e.code}`, code: e.code, name: e.name, grade: e.grade, credits: e.credits, semester: e.semester, kind: 'extra' as const })),
  ];
  return rows.sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code));
}

const KIND_LABEL: Record<Row['kind'], string> = { matched: 'Müfredat', renamed: 'Yeni kodu', slot: 'Seçmeli', extra: 'Ek ders' };

interface Props {
  data: AppData | null;
  dept: string;
  onSelectDept: (id: string) => void;
}

export default function TranscriptImport({ data, dept, onSelectDept }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ count: number; gpa: number; buisGpa?: number } | null>(null);
  const [entryYear, setEntryYear] = useEntryYear();
  const [choice, setChoice] = useVersionChoice(dept);
  const [, setGrades] = useGrades(dept);
  const [, setOldGrades] = useOldGrades(dept);
  const [, setRepeat] = useRepeatMode(dept);
  const [, setEdits] = useCourseEdits(dept);
  const [, setElectives] = useElectives(dept);
  const [, setPool] = useCoursePool();
  const [, setAssignments] = useAssignments(dept);

  const transcript = useMemo(() => (text.trim() ? parseTranscript(text) : null), [text]);
  const year = transcript?.entryYear ? String(transcript.entryYear) : entryYear;
  const byYear = resolveCurriculum(data, dept, year, choice);
  let resolved = byYear;
  if (transcript?.courses.length && byYear.automatic) {
    // Students are sometimes moved to a newer programme: without a manual choice, take the edition the record fits best.
    const fit = (semesters: Course[][]) => planImport(transcript, semesters).matched.length;
    let best = fit(byYear.semesters);
    for (const v of versionsFor(data, dept)) {
      const candidate = resolveCurriculum(data, dept, year, v.id);
      const score = fit(candidate.semesters);
      if (score > best) { best = score; resolved = candidate; }
    }
  }
  const switched = resolved.version?.id !== byYear.version?.id;
  const plan = transcript?.courses.length && dept ? planImport(transcript, resolved.semesters) : null;
  const rows = plan ? previewRows(plan, resolved.semesters) : [];
  const transcriptDept = departmentId(transcript?.department);
  const otherDept = transcriptDept && transcriptDept !== dept ? transcriptDept : '';

  const credits = rows.reduce((sum, r) => sum + r.credits, 0);
  const gpa = credits ? rows.reduce((sum, r) => sum + points[r.grade] * r.credits, 0) / credits : 0;
  const buisGpa = transcript?.gpa;
  const gpaMatches = buisGpa !== undefined && Math.abs(gpa - buisGpa) < 0.005;

  const reset = () => setText('');
  const close = () => { setOpen(false); reset(); };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData.getData('text/html');
    const tableRows = html ? tableText(html) : '';
    if (tableRows) { e.preventDefault(); setText(tableRows); }
  };

  const apply = () => {
    if (!plan || !transcript) return;
    if (transcript.entryYear) setEntryYear(() => String(transcript.entryYear));
    if (switched && resolved.version) setChoice(() => resolved.version!.id);
    const byId = new Map(resolved.semesters.flat().map(c => [c.id, c]));
    setGrades(prev => {
      const next = { ...prev };
      for (const m of plan.matched) next[m.courseId] = m.grade;
      for (const s of plan.slots) next[s.courseId] = s.grade;
      for (const e of plan.extras) next[extraId(e.code)] = e.grade;
      return next;
    });
    const repeated = plan.matched.filter(m => m.previousGrade);
    setRepeat(prev => ({ ...prev, ...Object.fromEntries(repeated.map(m => [m.courseId, true])) }));
    setOldGrades(prev => ({ ...prev, ...Object.fromEntries(repeated.map(m => [m.courseId, m.previousGrade!])) }));
    setEdits(prev => {
      const next = { ...prev };
      for (const s of plan.slots) next[s.courseId] = { ...next[s.courseId], name: `${s.code} · ${displayName(s.name)}` };
      for (const m of plan.matched) if (byId.get(m.courseId)?.type === 'select') next[m.courseId] = { ...next[m.courseId], code: m.code };
      for (const e of plan.extras) next[extraId(e.code)] = { name: displayName(e.name) };
      return next;
    });
    setElectives(prev => {
      const next: Record<string, Course[]> = {};
      for (const [semester, list] of Object.entries(prev)) next[semester] = list.filter(c => !c.id.startsWith('elective-buis-'));
      for (const e of plan.extras) {
        next[e.semester] = [...(next[e.semester] ?? []), { id: extraId(e.code), code: e.code, name: '', credits: e.credits, type: 'customInput' }];
      }
      return next;
    });
    const poolCourses = [...plan.slots, ...plan.extras];
    setPool(prev => [
      ...prev.filter(c => !c.id.startsWith('pool-buis-')),
      ...poolCourses.map(c => ({ id: poolId(c.code), code: c.code, grade: c.grade, credits: c.credits })),
    ]);
    setAssignments(prev => ({ ...prev, ...Object.fromEntries(plan.slots.map(s => [s.courseId, poolId(s.code)])) }));
    setResult({ count: rows.length, gpa, buisGpa });
    setOpen(false);
    reset();
  };

  if (!open) {
    return (
      <div className="import-launch">
        {result ? (
          <div className="import-success" role="status">
            <span className="import-success-icon" aria-hidden="true">✓</span>
            <span>
              <strong>{result.count} ders BUIS’ten aktarıldı.</strong>{' '}
              GPA {result.gpa.toFixed(2)}{result.buisGpa !== undefined && (Math.abs(result.gpa - result.buisGpa) < 0.005 ? ', BUIS ile aynı.' : `, BUIS’te ${result.buisGpa.toFixed(2)}.`)}
            </span>
            <button type="button" className="import-link" onClick={() => { setResult(null); setOpen(true); }}>Yeniden aktar</button>
            <button type="button" className="import-close" aria-label="Kapat" onClick={() => setResult(null)}>×</button>
          </div>
        ) : (
          <button type="button" className="import-open" onClick={() => setOpen(true)} disabled={!dept}>
            <span aria-hidden="true">⇣</span> BUIS’ten notlarımı aktar
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="import-panel" aria-label="BUIS’ten not aktarma">
      <div className="import-head">
        <div>
          <p className="import-eyebrow">BUIS · Academic Records</p>
          <h2>{plan ? 'Aktarılacak notları kontrol et' : 'Notlarını BUIS’ten aktar'}</h2>
        </div>
        <button type="button" className="import-close" aria-label="Kapat" onClick={close}>×</button>
      </div>

      {!plan && (
        <>
          <p className="import-lead">Notların BUIS’teki Academic Records kaydından okunur. Kayıt yalnızca bu tarayıcıda işlenir; hiçbir sunucuya gönderilmez ve saklanmaz.</p>
          <ol className="import-steps">
            <li>BUIS’e giriş yap, sonra <a href={RECORDS_URL} target="_blank" rel="noreferrer">Academic Records</a> sayfasını aç.</li>
            <li>Sayfanın tamamını kopyala: <kbd>⌘/Ctrl</kbd> + <kbd>A</kbd>, sonra <kbd>⌘/Ctrl</kbd> + <kbd>C</kbd>.</li>
            <li>Aşağıdaki kutuya yapıştır; notların aktarılmadan önce burada gösterilir.</li>
          </ol>
          <textarea
            className="import-text"
            aria-label="Academic Records metni"
            placeholder="Academic Records sayfasını buraya yapıştır…"
            value={text}
            onPaste={handlePaste}
            onChange={e => setText(e.target.value)}
            rows={4}
          />
          {transcript && <p className="import-warning" role="alert">Ders satırı bulunamadı. Academic Records sayfasının tamamını kopyaladığından emin ol.</p>}
        </>
      )}

      {plan && transcript && (
        <div className="import-preview">
          <div className="import-stats">
            <div className="import-stat"><span>Aktarılacak</span><strong>{rows.length} ders</strong><small>{credits} kredi</small></div>
            <div className="import-stat"><span>Dönem</span><strong>{transcript.terms.length}</strong><small>{transcript.terms[0]?.slice(0, 4)}–{transcript.terms.at(-1)?.slice(5, 9)}</small></div>
            <div className="import-stat"><span>Giriş yılı</span><strong>{transcript.entryYear ?? '—'}</strong><small>{resolved.version ? resolved.version.baslik : departmentName(data, dept)}</small></div>
            <div className={`import-stat${gpaMatches ? ' is-ok' : ''}`}>
              <span>GPA</span><strong>{gpa.toFixed(2)}</strong>
              <small>{buisGpa === undefined ? 'BUIS GPA’sı okunamadı' : gpaMatches ? '✓ BUIS ile aynı' : `BUIS’te ${buisGpa.toFixed(2)}`}</small>
            </div>
          </div>

          {otherDept && (
            <p className="import-warning">
              Kayıttaki bölüm <strong>{departmentName(data, otherDept)}</strong>, seçili bölüm farklı.{' '}
              <button type="button" className="import-link" onClick={() => onSelectDept(otherDept)}>{departmentName(data, otherDept)} bölümüne geç</button>
            </p>
          )}
          {switched && resolved.version && (
            <p className="import-info">Kayıt <strong>{resolved.version.baslik}</strong> programına daha çok uyuyor; aktarınca müfredat bu programa geçer.</p>
          )}

          <div className="import-table-wrap">
            <table className="import-table">
              <thead><tr><th>Ders</th><th>Not</th><th>Kredi</th><th>Yeri</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.key}>
                    <td><span className="import-code">{r.code}</span><span className="import-name">{displayName(r.name)}</span></td>
                    <td><span className="import-grade">{r.grade}</span>{r.previousGrade && <span className="import-prev" title="Tekrar alınan ders; önceki not ortalamadan çıkar">önceki {r.previousGrade}</span>}</td>
                    <td>{r.credits}</td>
                    <td>
                      <span className={`import-chip is-${r.kind}`}>{r.kind === 'renamed' ? `${KIND_LABEL.renamed}: ${r.rowCode}` : KIND_LABEL[r.kind]}</span>
                      <span className="import-sem">{r.semester + 1}. dönem</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {plan.skipped.length > 0 && (
            <p className="import-fineprint">
              Atlanan {plan.skipped.length} ders (devam eden ya da ortalamaya girmeyen): {plan.skipped.map(s => (s.grade ? `${s.code} (${s.grade})` : s.code)).join(', ')}.
            </p>
          )}

          <div className="import-actions">
            <p className="import-fineprint">Bu derslerin {departmentName(data, dept)} bölümündeki mevcut notları güncellenir; diğer notların değişmez.</p>
            <div className="import-buttons">
              <button type="button" className="import-secondary" onClick={reset}>Başka kayıt yapıştır</button>
              <button type="button" className="import-apply" onClick={apply}>{rows.length} dersi aktar</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
