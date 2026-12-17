import { useEffect, useState } from 'react';
import { resolveCurriculum } from './curriculum';
import type { AppData } from './curriculum';
import { useEntryYear, useVersionChoice } from './gradeStorage';

export function useAppData() {
  const [appData, setAppData] = useState<AppData | null>(null);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data.json`)
      .then(res => { if (!res.ok) throw new Error('Catalogue request failed'); return res.json(); })
      .then(setAppData)
      .catch(() => setLoadError(true));
  }, []);
  return { appData, loadError };
}

/** The curriculum edition shown for a department: the hand-picked one, else the one for the entry year. */
export function useCurriculum(appData: AppData | null, dept: string) {
  const [entryYear, setEntryYear] = useEntryYear();
  const [choice, setChoice] = useVersionChoice(dept);
  const resolved = resolveCurriculum(appData, dept, entryYear, choice);
  return { ...resolved, entryYear, choice, setEntryYear: (year: string) => setEntryYear(() => year), setChoice: (id: string) => setChoice(() => id) };
}
