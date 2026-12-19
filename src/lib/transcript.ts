import type { Course } from './gradeStorage';
import { acceptedCodes, normalizeCode } from './curriculum';
import { LETTER_GRADES } from './grades';

/**
 * Reads the text of BUIS "Academic Records" (/scripts/stuinfar.asp) as copied from the browser.
 * Each term starts with "Semester : 2025/2026-2" and lists rows of
 * Code.Section | Course Name | Grade | Credit | Ects | Type | Repeat.
 * Everything happens on the device; nothing is sent anywhere.
 */

export interface TranscriptCourse {
  code: string;
  name: string;
  grade: string;
  credits: number;
  term: string;
}

export interface Transcript {
  entryYear?: number;
  department?: string;
  /** Cumulative GPA printed on the record, for checking the import. */
  gpa?: number;
  /** Terms oldest first, e.g. ["2023/2024-1", "2023/2024-2", "2024/2025-1"]. */
  terms: string[];
  courses: TranscriptCourse[];
}

/** Letter grades that enter the GPA. BUIS writes a fail as F on newer records. */
export const GPA_GRADES = new Set([...LETTER_GRADES, 'F']);
const ANY_GRADE = /^(AA|BA|BB|CB|CC|DC|DD|FF|F|P|NP|W|I|T|S|U|EX|NA|IP|NC|ND|E)$/;
const CODE = /^([A-Z]{2,5})\s*(\d{2}[0-9A-Z])\s*\.\s*(\d{2})\b\s*(.*)$/;
const TERM = /Semester\s*:\s*(\d{4}\/\d{4}-[123])/i;
const NUMBER = /^\d+(?:[.,]\d+)?$/;

export const toGpaGrade = (grade: string) => (grade === 'F' ? 'FF' : grade);
const termKey = (term: string) => Number(term.slice(0, 4)) * 10 + Number(term.slice(-1));

function parseRest(rest: string) {
  const cells = rest.split('\t').map(cell => cell.trim());
  if (cells.length >= 4 && NUMBER.test(cells[2] ?? '') && NUMBER.test(cells[3] ?? '')) {
    return { name: cells[0], grade: cells[1], credits: Number(cells[2].replace(',', '.')) };
  }
  // Space-separated copy: read the numbers from the end so the name can hold anything.
  const m = rest.replace(/\s+/g, ' ').trim()
    .match(/^(.*?)(?: (AA|BA|BB|CB|CC|DC|DD|FF|F|P|NP|W|I|T|S|U|EX|NA|IP|NC))? (\d+(?:[.,]\d+)?) (\d+(?:[.,]\d+)?)(?: [A-Z])?(?: [A-Z]{2,5} ?\d{2}[0-9A-Z])?$/);
  if (!m) return null;
  return { name: m[1].trim(), grade: m[2] ?? '', credits: Number(m[3].replace(',', '.')) };
}

export function parseTranscript(text: string): Transcript {
  const courses: TranscriptCourse[] = [];
  const seen = new Set<string>();
  let term = '';
  let entryYear: number | undefined;
  let department: string | undefined;
  let gpa: number | undefined;

  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\u00a0/g, ' ').trim();
    if (!line) continue;
    const termMatch = line.match(TERM);
    if (termMatch) { term = termMatch[1]; continue; }
    const declared = line.match(/^EntryYear\s*:\s*(\d{4})$/);
    if (declared && !entryYear) entryYear = Number(declared[1]);
    const student = line.match(/(?:Student|Öğrenci)(?:\s*(?:Id|No|Number|Numarası))?\s*:?\s*(\d{10})\b/i);
    if (student && !entryYear) {
      const year = Number(student[1].slice(0, 4));
      if (year >= 1950 && year <= 2100) entryYear = year;
    }
    const dept = line.match(/^(?:Department|Bölüm)\s*:?\s*\t?\s*(.+)$/i);
    if (dept && !department) department = dept[1].replace(/\s+/g, ' ').trim();

    const printed = line.match(/\bGPA\s*:\s*\t?\s*(\d)[.,](\d{1,2})\b/);
    if (printed && gpa === undefined) gpa = Number(`${printed[1]}.${printed[2]}`);

    const code = line.match(CODE);
    if (!code || !term) continue;
    const rest = parseRest(code[4]);
    if (!rest || !(rest.credits >= 0 && rest.credits <= 10)) continue;
    const grade = ANY_GRADE.test(rest.grade) ? rest.grade : '';
    const course = { code: `${code[1]} ${code[2]}`, name: rest.name, grade, credits: rest.credits, term };
    const key = `${term}|${course.code}|${code[3]}`;
    if (seen.has(key)) continue; // Nested BUIS tables can repeat a row in the copied text.
    seen.add(key);
    courses.push(course);
  }

  const terms = [...new Set(courses.map(c => c.term))].sort((a, b) => termKey(a) - termKey(b));
  return { entryYear, department, gpa, terms, courses };
}

export interface Attempt { latest: TranscriptCourse; previous?: TranscriptCourse; }

/** The last graded attempt per course code (BUIS counts the most recent grade of a repeated course). */
export function gradedAttempts(transcript: Transcript) {
  const byCode = new Map<string, TranscriptCourse[]>();
  for (const course of [...transcript.courses].sort((a, b) => termKey(a.term) - termKey(b.term))) {
    if (!GPA_GRADES.has(course.grade)) continue;
    const key = normalizeCode(course.code);
    byCode.set(key, [...(byCode.get(key) ?? []), course]);
  }
  const attempts = new Map<string, Attempt>();
  for (const [code, list] of byCode) attempts.set(code, { latest: list[list.length - 1], previous: list[list.length - 2] });
  return attempts;
}

export interface ImportPlan {
  /** Curriculum rows filled from a course with the same (or an earlier/equivalent) code. */
  matched: { courseId: string; code: string; name: string; rowCode: string; grade: string; previousGrade?: string }[];
  /** Elective rows filled with a course that has the row's credits. */
  slots: { courseId: string; code: string; name: string; grade: string; credits: number }[];
  /** Graded courses without a free row; added as extra courses in the term they were taken. */
  extras: { semester: number; code: string; name: string; grade: string; credits: number }[];
  /** Courses still in progress or with grades that do not enter the GPA (W, P, …). */
  skipped: { code: string; grade: string }[];
  /** Student terms (regular terms only), used to place extras. */
  regularTerms: string[];
}

export function planImport(transcript: Transcript, semesters: Course[][]): ImportPlan {
  const attempts = gradedAttempts(transcript);
  const used = new Set<string>();
  const matched: ImportPlan['matched'] = [];
  const filledRows = new Set<string>();

  semesters.forEach(semester => semester.forEach(course => {
    if (course.type === 'customInput') return;
    for (const code of acceptedCodes(course)) {
      const attempt = attempts.get(code);
      if (!attempt || used.has(code)) continue;
      used.add(code);
      filledRows.add(course.id);
      matched.push({
        courseId: course.id, code: attempt.latest.code, name: attempt.latest.name, rowCode: course.code, grade: toGpaGrade(attempt.latest.grade),
        previousGrade: attempt.previous ? toGpaGrade(attempt.previous.grade) : undefined,
      });
      break;
    }
  }));

  const regularTerms = transcript.terms.filter(term => !term.endsWith('-3'));
  const semesterOf = (term: string) => {
    const index = regularTerms.filter(t => termKey(t) <= termKey(term)).length - 1;
    return Math.min(Math.max(index, 0), Math.max(semesters.length - 1, 0));
  };

  const slots: ImportPlan['slots'] = [];
  const extras: ImportPlan['extras'] = [];
  const freeSlots = semesters.map(semester => semester.filter(c => c.type === 'customInput'));
  for (const [code, attempt] of attempts) {
    if (used.has(code)) continue;
    const { latest } = attempt;
    const semester = semesterOf(latest.term);
    const order = [semester, ...freeSlots.keys()].filter((s, i, all) => all.indexOf(s) === i);
    let slot: Course | undefined;
    for (const s of order) {
      slot = freeSlots[s]?.find(c => c.credits === latest.credits && !filledRows.has(c.id));
      if (slot) break;
    }
    const item = { code: latest.code, name: latest.name, grade: toGpaGrade(latest.grade), credits: latest.credits };
    if (slot && latest.credits > 0) {
      filledRows.add(slot.id);
      slots.push({ courseId: slot.id, ...item });
    } else if (latest.credits > 0) {
      extras.push({ semester, ...item });
    }
  }

  const graded = new Set(attempts.keys());
  const skipped = transcript.courses
    .filter(c => !graded.has(normalizeCode(c.code)))
    .filter((c, i, all) => all.findIndex(o => o.code === c.code) === i)
    .map(c => ({ code: c.code, grade: c.grade }));

  return { matched, slots, extras, skipped, regularTerms };
}

/** English department names on BUIS → toolbox department ids. */
export const DEPARTMENT_IDS: Record<string, string> = {
  'MANAGEMENT INFORMATION SYSTEMS': 'ybs',
  'INTERNATIONAL TRADE': 'intt',
  'TOURISM ADMINISTRATION': 'tourism',
  'TOURISM MANAGEMENT': 'tourism',
  'MANAGEMENT': 'man',
  'BUSINESS ADMINISTRATION': 'man',
  'ECONOMICS': 'ikt',
  'POLITICAL SCIENCE AND INTERNATIONAL RELATIONS': 'pols',
  'COMPUTER ENGINEERING': 'cmpe',
  'ELECTRICAL AND ELECTRONICS ENGINEERING': 'ee',
  'INDUSTRIAL ENGINEERING': 'ie',
  'CIVIL ENGINEERING': 'ce',
  'CHEMICAL ENGINEERING': 'che',
  'MECHANICAL ENGINEERING': 'me',
  'PHYSICS': 'phys',
  'CHEMISTRY': 'chem',
  'MATHEMATICS': 'math',
  'MOLECULAR BIOLOGY AND GENETICS': 'mbg',
  'SOCIOLOGY': 'soc',
  'PSYCHOLOGY': 'psy',
  'HISTORY': 'hist',
  'PHILOSOPHY': 'phil',
  'LINGUISTICS': 'ling',
  'TRANSLATION AND INTERPRETING STUDIES': 'trans',
  'WESTERN LANGUAGES AND LITERATURES': 'west',
  'TURKISH LANGUAGE AND LITERATURE': 'tll',
  'COMPUTER EDUCATION AND EDUCATIONAL TECHNOLOGY': 'bote',
  'EDUCATIONAL SCIENCES': 'ed',
  'LAW': 'law',
};

export function departmentId(name?: string) {
  if (!name) return undefined;
  const key = name.toUpperCase().replace(/&/g, 'AND').replace(/\s+/g, ' ').trim();
  return DEPARTMENT_IDS[key];
}
