import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
export const THEME_KEY = 'boun-toolbox:theme';

/** A saved choice wins; without one the system setting decides. */
export function resolveTheme(saved: string | null, prefersDark: boolean): Theme {
  if (saved === 'light' || saved === 'dark') return saved;
  return prefersDark ? 'dark' : 'light';
}

const readSaved = () => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } };
const systemQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => resolveTheme(readSaved(), systemQuery().matches));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b2140' : '#003368');
  }, [theme]);

  // Follow the system setting until the visitor picks a theme themselves.
  useEffect(() => {
    const query = systemQuery();
    const onChange = () => { if (!readSaved()) setTheme(resolveTheme(null, query.matches)); };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const toggle = () => setTheme(current => {
    const next: Theme = current === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch { /* private mode: the choice lasts this visit */ }
    return next;
  });

  return { theme, toggle };
}
