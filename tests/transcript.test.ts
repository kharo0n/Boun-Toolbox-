import test from 'node:test';
import assert from 'node:assert/strict';
import { departmentId, gradedAttempts, parseTranscript, planImport } from '../src/lib/transcript';
import type { Course } from '../src/lib/gradeStorage';

// Synthetic record in the layout of BUIS Academic Records (newest term first), as Chrome copies it.
const record = [
  'Name:\tTEST STUDENT',
  'Student:\t2023500000\tGPA:\t2,50',
  'Department:\tMANAGEMENT INFORMATION SYSTEMS',
  'Semester : 2024/2025-1\tOverall Attempted : 15+0',
  'Code.Section\tCourse Name\tGrade\tCredit\tEcts\tType\tRepeat',
  'HTR 311 .05\tHISTORY OF THE TURKISH REPUBLIC I\t\t2\t3\t\t',
  'MIS 113 .01\tPRINCIPLES OF MANAGEMENT\tBB\t3\t5\tR\tMIS 113',
  'Semester : 2023/2024-3\tGPA : 2,40',
  'AD 48T .01\tSPECIAL TOPICS\tAA\t3\t6\t\t',
  'Semester : 2023/2024-2\tGPA : 2,40',
  'Code.Section\tCourse Name\tGrade\tCredit\tEcts\tType\tRepeat',
  'PSY 101 .02\tINTRODUCTION TO PSYCHOLOGY\tW\t3\t5\t\t',
  'HIST 105 .01\tHISTORY OF CIVILIZATION\tCB\t3\t5\t\t',
  'Semester : 2023/2024-1\tGPA : 2,40',
  'Code.Section\tCourse Name\tGrade\tCredit\tEcts\tType\tRepeat',
  'MIS 113 .01\tPRINCIPLES OF MANAGEMENT\tF\t3\t5\t\t',
  'CMPE150 .03\tINTRODUCTION TO COMPUTING\tDD\t3\t5\t\t',
  'MIS 113 .01\tPRINCIPLES OF MANAGEMENT\tF\t3\t5\t\t',
].join('\n');

test('reads terms, student entry year, department, printed GPA and every course row', () => {
  const t = parseTranscript(record);
  assert.equal(t.entryYear, 2023);
  assert.equal(t.department, 'MANAGEMENT INFORMATION SYSTEMS');
  assert.equal(t.gpa, 2.5);
  assert.deepEqual(t.terms, ['2023/2024-1', '2023/2024-2', '2023/2024-3', '2024/2025-1']);
  assert.equal(t.courses.length, 7, 'the duplicated row is read once');
  assert.deepEqual(t.courses.find(c => c.code === 'AD 48T'), { code: 'AD 48T', name: 'SPECIAL TOPICS', grade: 'AA', credits: 3, term: '2023/2024-3' });
  assert.equal(t.courses.find(c => c.code === 'HTR 311')?.grade, '');
  assert.equal(departmentId(t.department), 'ybs');
});

test('reads space-separated copies, keeping names that end in a numeral', () => {
  const t = parseTranscript('Semester : 2025/2026-1\nHTR 311 .05 HISTORY OF THE TURKISH REPUBLIC II 2 3\nMIS 236 .01 DATABASE SYSTEMS BA 3 6\nTK 222 .06 TURKISH FOR NATIVE SPEAKERS II CC 2 3 R TK 222');
  assert.deepEqual(t.courses.map(c => [c.code, c.name, c.grade, c.credits]), [
    ['HTR 311', 'HISTORY OF THE TURKISH REPUBLIC II', '', 2],
    ['MIS 236', 'DATABASE SYSTEMS', 'BA', 3],
    ['TK 222', 'TURKISH FOR NATIVE SPEAKERS II', 'CC', 2],
  ]);
});

test('the latest graded attempt counts and the one before it is kept as the old grade', () => {
  const attempts = gradedAttempts(parseTranscript(record));
  assert.equal(attempts.get('MIS113')?.latest.grade, 'BB');
  assert.equal(attempts.get('MIS113')?.previous?.grade, 'F');
  assert.equal(attempts.has('PSY101'), false, 'W does not enter the GPA');
  assert.equal(attempts.has('HTR311'), false, 'courses in progress have no grade');
});

const fixed = (id: string, code: string, credits = 3, extra: Partial<Course> = {}): Course => ({ id, code, name: code, credits, type: 'fixed', ...extra });
const slot = (id: string, credits = 3): Course => ({ id, code: 'Elective', name: 'Elective', credits, type: 'customInput' });

test('plans rows by current, old and equivalent codes; fills electives by credits; adds the rest to their term', () => {
  const semesters: Course[][] = [
    [fixed('s1-ad220', 'AD 220', 3, { oldCodes: ['MIS 113'] }), fixed('s1-cmpe150', 'CMPE 150'), slot('s1-el', 4)],
    [fixed('s2-chem103', 'CHEM 103', 3, { equivalents: ['HIST 105'] }), slot('s2-el')],
  ];
  const plan = planImport(parseTranscript(record), semesters);
  assert.deepEqual(plan.matched, [
    { courseId: 's1-ad220', code: 'MIS 113', name: 'PRINCIPLES OF MANAGEMENT', rowCode: 'AD 220', grade: 'BB', previousGrade: 'FF' },
    { courseId: 's1-cmpe150', code: 'CMPE 150', name: 'INTRODUCTION TO COMPUTING', rowCode: 'CMPE 150', grade: 'DD', previousGrade: undefined },
    { courseId: 's2-chem103', code: 'HIST 105', name: 'HISTORY OF CIVILIZATION', rowCode: 'CHEM 103', grade: 'CB', previousGrade: undefined },
  ]);
  // AD 48T (3 credits, summer after the second term) takes the free 3-credit slot of semester 2.
  assert.deepEqual(plan.slots, [{ courseId: 's2-el', code: 'AD 48T', name: 'SPECIAL TOPICS', grade: 'AA', credits: 3 }]);
  assert.deepEqual(plan.extras, []);
  assert.deepEqual(plan.skipped, [{ code: 'HTR 311', grade: '' }, { code: 'PSY 101', grade: 'W' }]);
});

test('without a matching free elective row a course becomes an extra in the term it was taken', () => {
  const plan = planImport(parseTranscript(record), [[fixed('a', 'MIS 113')], [fixed('b', 'CMPE 150')], [fixed('c', 'HIST 105')]]);
  assert.deepEqual(plan.extras, [{ semester: 1, code: 'AD 48T', name: 'SPECIAL TOPICS', grade: 'AA', credits: 3 }]);
});
