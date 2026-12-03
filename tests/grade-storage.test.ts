import test from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { useGradeDepartment, useGrades } from '../src/lib/gradeStorage';

test('grades survive remounts and department switches, including blocked storage', () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://toolbox.test/' });
  const win = dom.window;
  Object.assign(globalThis, { window: win, document: win.document, localStorage: win.localStorage,
    Event: win.Event, IS_REACT_ACT_ENVIRONMENT: true });
  function useBook() {
    const department = useGradeDepartment();
    const [grades, setGrades] = useGrades(department.selectedDeptId);
    return { ...department, grades, setGrades };
  }
  let book: ReturnType<typeof useBook>;
  function Probe() {
    const current = useBook();
    useLayoutEffect(() => { book = current; }, [current]);
    return null;
  }
  const mount = () => {
    const root = createRoot(win.document.getElementById('root')!);
    act(() => root.render(createElement(Probe)));
    return root;
  };
  let root = mount();
  act(() => book.setSelectedDeptId('ec'));
  act(() => book.setGrades(previous => ({ ...previous, intro: 'FF' })));
  act(() => book.setSelectedDeptId('me'));
  assert.deepEqual(book!.grades, {});
  act(() => book.setGrades(previous => ({ ...previous, intro: 'BA' })));
  act(() => book.setSelectedDeptId('ec'));
  act(() => root.unmount());
  root = mount();
  assert.equal(book!.selectedDeptId, 'ec');
  assert.equal(book!.grades.intro, 'FF');
  // A fresh edit merges with the latest stored grades, even before a storage event arrives.
  win.localStorage.setItem('boun-toolbox:grades:v1:ec:grades', '{"intro":"FF","math":"CC"}');
  act(() => book.setGrades(previous => ({ ...previous, intro: 'AA' })));
  assert.deepEqual(book!.grades, { intro: 'AA', math: 'CC' });
  win.Storage.prototype.setItem = () => { throw new Error('Quota exceeded'); };
  act(() => book.setGrades(previous => ({ ...previous, intro: 'BB' })));
  assert.equal(book!.grades.intro, 'BB');
  assert.equal(book!.storageError, true);
  act(() => root.unmount());
  win.close();
});
