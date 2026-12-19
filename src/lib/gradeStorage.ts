import { useMemo, useState, useSyncExternalStore } from 'react';

export interface Course {
  id: string;
  code: string;
  name: string;
  credits: number;
  type: 'fixed' | 'customInput' | 'select';
  options?: string[];
  /** Codes the same course carried earlier, e.g. MIS 113 before it became AD 220. */
  oldCodes?: string[];
  /** Other courses the department accepts in this row. */
  equivalents?: string[];
}

interface PoolCourse {
  id: string;
  code: string;
  grade: string;
  credits: number;
}

type Guard<T> = (value: unknown) => value is T;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === 'string';
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
const isCredits = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10;
const isEdit = (v: unknown): v is Pick<Partial<Course>, 'code' | 'name'> => isRecord(v) &&
  (v.code === undefined || isString(v.code)) && (v.name === undefined || isString(v.name));
const isElectiveList = (v: unknown): v is Course[] => Array.isArray(v) && v.every(c =>
  isRecord(c) && isString(c.id) && isString(c.code) && isString(c.name) && c.type === 'customInput' && isCredits(c.credits));
const isPool = (v: unknown): v is PoolCourse[] => Array.isArray(v) && v.every(c =>
  isRecord(c) && isString(c.id) && isString(c.code) && isString(c.grade) && isCredits(c.credits));
function dictionary<T>(valid: Guard<T>) {
  return (v: unknown): v is Record<string, T> => isRecord(v) && Object.values(v).every(valid);
}

const prefix = 'boun-toolbox:grades:v1:';
const changed = 'boun-toolbox-grades-changed';
const unavailable = Symbol('unavailable');
const unsaved = new Map<string, string>();

function read(key: string) {
  if (unsaved.has(key)) return unsaved.get(key)!;
  try { return localStorage.getItem(key); }
  catch { return unavailable; }
}

function write(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  try {
    localStorage.setItem(key, raw);
    unsaved.delete(key);
  } catch {
    unsaved.set(key, raw);
  }
  window.dispatchEvent(new Event(changed));
}

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(changed, notify);
  };
}

function decode<T>(raw: ReturnType<typeof read>, fallback: T, valid: Guard<T>): T {
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (valid(parsed)) return parsed;
    } catch { /* Ignore incomplete or obsolete entries. */ }
  }
  return fallback;
}

function useField<T>(key: string, fallback: T, valid: Guard<T>) {
  const raw = useSyncExternalStore(subscribe, () => read(key));
  const value = useMemo(() => decode(raw, fallback, valid), [raw, fallback, valid]);
  const update = (change: (previous: T) => T) => write(key, change(decode(read(key), fallback, valid)));
  return [value, update] as const;
}

const emptyStrings: Record<string, string> = {};
const emptyFlags: Record<string, boolean> = {};
const emptyEdits: Record<string, Partial<Course>> = {};
const emptyCourses: Record<string, Course[]> = {};
const emptyPool: PoolCourse[] = [];
const strings = dictionary(isString);
const flags = dictionary(isBoolean);
const edits = dictionary(isEdit);
const electives = dictionary(isElectiveList);

export function useGradeDepartment() {
  const key = prefix + 'department';
  // Other tabs may work on different departments. Restore only when opening a page.
  const [selectedDeptId, setDepartment] = useState(() => decode(read(key), '', isString));
  const setSelectedDeptId = (id: string) => { write(key, id); setDepartment(id); };
  const storageError = useSyncExternalStore(subscribe, () => unsaved.size > 0 || read(key) === unavailable);
  return { selectedDeptId, setSelectedDeptId, storageError };
}

function departmentKey(department: string, field: string) {
  return prefix + department + ':' + field;
}

export const useGrades = (dept: string) => useField(departmentKey(dept, 'grades'), emptyStrings, strings);
export const useOldGrades = (dept: string) => useField(departmentKey(dept, 'oldGrades'), emptyStrings, strings);
export const useRepeatMode = (dept: string) => useField(departmentKey(dept, 'repeat'), emptyFlags, flags);
export const useCourseEdits = (dept: string) => useField(departmentKey(dept, 'edits'), emptyEdits, edits);
export const useElectives = (dept: string) => useField(departmentKey(dept, 'electives'), emptyCourses, electives);
export const useAssignments = (dept: string) => useField(departmentKey(dept, 'assignments'), emptyStrings, strings);
export const useCoursePool = () => useField(prefix + 'pool', emptyPool, isPool);
/** Entry year as typed ("2023"); one student, so it is shared by every department. */
export const useEntryYear = () => useField(prefix + 'entryYear', '', isString);
/** Curriculum edition picked by hand; empty means "follow the entry year". */
export const useVersionChoice = (dept: string) => useField(departmentKey(dept, 'version'), '', isString);

export const saveHint = 'Notların bu tarayıcıda otomatik saklanır.';
export const saveError = 'Tarayıcı kaydı kullanılamıyor. Değişikliklerin yalnızca bu sekmede korunur.';
