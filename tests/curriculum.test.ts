import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { acceptedCodes, resolveCurriculum, versionForYear, versionsFor } from '../src/lib/curriculum';
import type { AppData } from '../src/lib/curriculum';
import { parseTranscript, planImport } from '../src/lib/transcript';

const data: AppData = JSON.parse(readFileSync(new URL('../public/data.json', import.meta.url), 'utf8'));

test('every curriculum edition has unique row ids, valid credits and an entry-year order without gaps', () => {
  for (const [dept, versions] of Object.entries(data.mufredatSurumleri ?? {})) {
    assert.ok(data.dersProgramlari[dept], `${dept} has a current programme`);
    assert.equal(versions[0].donemler, undefined, `${dept}: newest edition uses dersProgramlari`);
    for (const v of versions) {
      const rows = resolveCurriculum(data, dept, '', v.id).semesters.flat();
      assert.equal(new Set(rows.map(r => r.id)).size, rows.length, `${dept}/${v.id} ids are unique`);
      for (const r of rows) assert.ok(r.credits >= 0 && r.credits <= 10, `${dept}/${v.id}/${r.id} credits`);
    }
    for (let year = 2010; year <= 2030; year++) assert.ok(versionForYear(versions, year), `${dept} ${year}`);
  }
});

test('entry year picks the matching MIS curriculum and a manual choice wins', () => {
  const pick = (year: string, choice = '') => resolveCurriculum(data, 'ybs', year, choice).version?.id;
  assert.equal(pick('2022'), '2013');
  assert.equal(pick('2023'), '2023');
  assert.equal(pick('2024'), '2024');
  assert.equal(pick('2026'), '2024');
  assert.equal(pick(''), '2024');
  assert.equal(pick('2010'), '2013');
  assert.equal(pick('2023', '2024'), '2024');
  assert.equal(resolveCurriculum(data, 'cmpe', '2020', '').version, null);
  assert.ok(resolveCurriculum(data, 'cmpe', '2020', '').semesters.length > 0);
});

test('renamed MIS and INTT courses keep their old codes and row ids, so saved grades stay put', () => {
  const ybs = data.dersProgramlari.ybs.flat();
  const ad220 = ybs.find(c => c.id === 'ybs-s1-mis113')!;
  assert.equal(ad220.code, 'AD 220');
  assert.deepEqual(acceptedCodes(ad220), ['AD220', 'MIS113']);
  const intt = data.dersProgramlari.intt.flat().find(c => c.id === 'intt-s2-intt132')!;
  assert.deepEqual(acceptedCodes(intt), ['AD220', 'INTT132']);
  assert.ok(versionsFor(data, 'che').length === 2 && versionsFor(data, 'mbg').length === 2 && versionsFor(data, 'bote').length === 2);
});

test('an old-coded transcript fills the renamed rows of the current MIS programme', () => {
  const transcript = parseTranscript([
    'Student:\t2024500001\tGPA:\t3,00',
    'Semester : 2024/2025-1\tGPA : 3,00',
    'Code.Section\tCourse Name\tGrade\tCredit\tEcts\tType\tRepeat',
    'MIS 113 .01\tPRINCIPLES OF MANAGEMENT\tBB\t3\t5\t\t',
    'MIS 125 .01\tINTRO TO IS\tBB\t3\t5\t\t',
  ].join('\n'));
  const plan = planImport(transcript, resolveCurriculum(data, 'ybs', '2024', '').semesters);
  assert.deepEqual(plan.matched.map(m => [m.courseId, m.code, m.rowCode]), [
    ['ybs-s1-mis113', 'MIS 113', 'AD 220'],
    ['ybs-s1-mis125', 'MIS 125', 'MIS 125'],
  ]);
});

test('changed courses list renames and replacements once each', async () => {
  const { curriculumChanges } = await import('../src/lib/curriculum');
  const mis = curriculumChanges(data, 'ybs');
  assert.ok(mis.some(c => c.oldCode === 'MIS 113' && c.newCode === 'AD 220' && c.kind === 'renamed'));
  assert.equal(new Set(mis.map(c => `${c.oldCode}>${c.newCode}`)).size, mis.length);
  const che = curriculumChanges(data, 'che');
  assert.ok(che.some(c => c.oldCode === 'CHEM 103' && c.newCode === 'CHEM 101' && c.kind === 'replaced'));
  assert.deepEqual(curriculumChanges(data, 'no-such-dept'), []);
});
