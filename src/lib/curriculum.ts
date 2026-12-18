import type { Course } from './gradeStorage';

/**
 * A dated edition of a department's curriculum. The newest edition leaves `donemler` out and uses
 * `dersProgramlari[dept]`; older editions carry their own semesters. Entry years are inclusive.
 */
export interface CurriculumVersion {
  id: string;
  baslik: string;
  girisBaslangic?: number;
  girisBitis?: number;
  kaynak?: string;
  not?: string;
  donemler?: Course[][];
}

export interface Department { id: string; name: string; }
export interface Faculty { ad: string; bolumler: Department[]; }

export interface AppData {
  fakulteler: Faculty[];
  dersProgramlari: Record<string, Course[][]>;
  mufredatSurumleri?: Record<string, CurriculumVersion[]>;
}

export interface ResolvedCurriculum {
  versions: CurriculumVersion[];
  version: CurriculumVersion | null;
  semesters: Course[][];
  /** True when the edition follows the entry year rather than a manual choice. */
  automatic: boolean;
}

export const versionsFor = (data: AppData | null, dept: string) => data?.mufredatSurumleri?.[dept] ?? [];

const covers = (version: CurriculumVersion, year: number) =>
  (version.girisBaslangic ?? -Infinity) <= year && year <= (version.girisBitis ?? Infinity);

/** The edition a student who entered in `year` follows. Years outside every range get the nearest edition. */
export function versionForYear(versions: CurriculumVersion[], year?: number) {
  if (!versions.length) return null;
  if (!year) return versions[0];
  const match = versions.find(v => covers(v, year));
  if (match) return match;
  const earliest = Math.min(...versions.map(v => v.girisBaslangic ?? -Infinity));
  return year < earliest ? versions[versions.length - 1] : versions[0];
}

export function parseEntryYear(value: string) {
  const year = Number(value);
  return Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : undefined;
}

export function resolveCurriculum(data: AppData | null, dept: string, entryYear: string, choice: string): ResolvedCurriculum {
  const versions = versionsFor(data, dept);
  const chosen = versions.find(v => v.id === choice);
  const version = chosen ?? versionForYear(versions, parseEntryYear(entryYear));
  const semesters = version?.donemler ?? data?.dersProgramlari[dept] ?? [];
  return { versions, version, semesters, automatic: !chosen };
}

export const normalizeCode = (code: string) => code.toUpperCase().replace(/\s+/g, '');

/** Every code a curriculum row accepts: its own, codes it had before, official equivalents and listed options. */
export function acceptedCodes(course: Course) {
  return [course.code, ...(course.oldCodes ?? []), ...(course.equivalents ?? []), ...(course.type === 'select' ? course.options ?? [] : [])]
    .filter(code => /^[A-Za-z]{2,5}\s*\d{2}[0-9A-Za-z]$/.test(code.trim()))
    .map(normalizeCode);
}

export function entryYearOptions(now = new Date()) {
  const last = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1; // A new class enters every September.
  return Array.from({ length: last - 2009 }, (_, i) => last - i);
}

export function departmentName(data: AppData | null, dept: string) {
  for (const faculty of data?.fakulteler ?? []) {
    const found = faculty.bolumler.find(d => d.id === dept);
    if (found) return found.name;
  }
  return '';
}

export interface CourseChange {
  oldCode: string;
  newCode: string;
  name: string;
  semester: number;
  /** renamed: same course under a new code; replaced: a new course the department accepts instead. */
  kind: 'renamed' | 'replaced';
}

/**
 * Courses whose code changed in a department, read from every edition: `oldCodes` on a row mean the row
 * was renamed, `equivalents` on an older edition's row name the course that replaced it.
 */
export function curriculumChanges(data: AppData | null, dept: string): CourseChange[] {
  if (!data) return [];
  const editions = [data.dersProgramlari[dept] ?? [], ...versionsFor(data, dept).map(v => v.donemler ?? [])];
  const changes = new Map<string, CourseChange>();
  const add = (change: CourseChange) => {
    const key = `${normalizeCode(change.oldCode)}>${normalizeCode(change.newCode)}`;
    if (!changes.has(key)) changes.set(key, change);
  };
  for (const semesters of editions) {
    semesters.forEach((courses, i) => courses.forEach(course => {
      for (const oldCode of course.oldCodes ?? []) add({ oldCode, newCode: course.code, name: course.name, semester: i + 1, kind: 'renamed' });
      for (const newCode of course.equivalents ?? []) add({ oldCode: course.code, newCode, name: course.name, semester: i + 1, kind: 'replaced' });
    }));
  }
  return [...changes.values()].sort((a, b) => a.semester - b.semester || a.newCode.localeCompare(b.newCode));
}
