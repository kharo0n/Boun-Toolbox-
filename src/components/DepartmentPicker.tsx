import { useState } from 'react';
import type { AppData } from '../lib/curriculum';
import { foldSearch } from '../lib/text';
import './DepartmentPicker.css';

interface Props {
  data: AppData | null;
  selectedId: string;
  onSelect: (id: string) => void;
  /** Search text; while it is set, matching departments are listed without faculties. */
  query: string;
  /** Narrower rows for the three-column Curriculum GPA layout. */
  compact?: boolean;
}

/** Faculties that open into their departments, or a flat list of departments matching the search. */
export default function DepartmentPicker({ data, selectedId, onSelect, query, compact = false }: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const search = foldSearch(query.trim());

  const departmentButtons = (departments: { id: string; name: string }[], nested: boolean) => (
    <ul className={`dept-picker-list${nested ? ' is-nested' : ''}`}>
      {departments.map(dept => (
        <li key={dept.id}>
          <button type="button" className={selectedId === dept.id ? 'active' : ''} onClick={() => onSelect(dept.id)}>{dept.name}</button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={`dept-picker${compact ? ' is-compact' : ''}`}>
      {search
        ? departmentButtons((data?.fakulteler ?? []).flatMap(f => f.bolumler).filter(d => foldSearch(d.name).includes(search)), false)
        : data?.fakulteler.map(faculty => (
          <div key={faculty.ad} className="dept-picker-faculty">
            <button
              type="button"
              className={`dept-picker-faculty-btn${open[faculty.ad] ? ' open' : ''}`}
              aria-expanded={!!open[faculty.ad]}
              onClick={() => setOpen(prev => ({ ...prev, [faculty.ad]: !prev[faculty.ad] }))}
            >
              {faculty.ad}
              <span className="arrow" aria-hidden="true">▼</span>
            </button>
            {open[faculty.ad] && departmentButtons(faculty.bolumler, true)}
          </div>
        ))}
    </div>
  );
}
