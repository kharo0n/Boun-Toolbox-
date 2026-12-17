import { foldSearch } from './lib/text';
import { useState } from 'react';
import { useGradeDepartment, useGrades, useOldGrades, useRepeatMode, useCourseEdits, useElectives, saveHint, saveError } from './lib/gradeStorage';
import type { Course } from './lib/gradeStorage';
import { departmentName } from './lib/curriculum';
import { useAppData, useCurriculum } from './lib/useCurriculum';
import SiteNav from './components/SiteNav';
import CurriculumVersionBar from './components/CurriculumVersionBar';
import TranscriptImport from './components/TranscriptImport';
import './GPACalculator.css';

const gradePoints: Record<string, number> = {
  AA: 4.0, BA: 3.5, BB: 3.0, CB: 2.5, CC: 2.0, DC: 1.5, DD: 1.0, FF: 0.0,
};
const gradeOptions = ['', 'AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF'];

export default function GPACalculator() {
  const { appData, loadError } = useAppData();
  const { selectedDeptId, setSelectedDeptId, storageError } = useGradeDepartment();
  const [courseEdits, setCourseEdits] = useCourseEdits(selectedDeptId);
  const [searchTerm, setSearchTerm] = useState("");

  const [openFaculties, setOpenFaculties] = useState<Record<string, boolean>>({});

  const [grades, setGrades] = useGrades(selectedDeptId);
  const [oldGrades, setOldGrades] = useOldGrades(selectedDeptId);
  const [repeatMode, setRepeatMode] = useRepeatMode(selectedDeptId);
  const [newElectiveCourses, setNewElectiveCourses] = useElectives(selectedDeptId);
  const curriculum = useCurriculum(appData, selectedDeptId);

  const handleGradeChange = (id: string, val: string) => setGrades(prev => ({ ...prev, [id]: val }));
  const handleOldGradeChange = (id: string, val: string) => setOldGrades(prev => ({ ...prev, [id]: val }));
  const toggleRepeat = (id: string) => {
    if (repeatMode[id]) {
      setOldGrades(previous => {
        const next = { ...previous };
        delete next[id];
        return next;
      });
    }
    setRepeatMode(previous => ({ ...previous, [id]: !previous[id] }));
  };
  const handleNameChange = (id: string, name: string) => {
    setCourseEdits(prev => ({ ...prev, [id]: { ...prev[id], name } }));
  };
  const handleCourseSelect = (id: string, code: string) => {
    setCourseEdits(prev => ({ ...prev, [id]: { ...prev[id], code } }));
  };
  const selectDept = (id: string) => {
    setSelectedDeptId(id);
    // On a phone the faculty list sits above the curriculum; bring the chosen programme into view.
    if (window.matchMedia('(max-width: 900px)').matches) window.setTimeout(() => document.querySelector('.content-area')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const addNewElectiveCourse = (semesterIndex: number) => {
    const newCourse: Course = {
      id: `elective-${crypto.randomUUID()}`,
      code: '',
      name: '',
      credits: 0,
      type: 'customInput',
    };
    setNewElectiveCourses(prev => ({
      ...prev,
      [semesterIndex]: [...(prev[semesterIndex] || []), newCourse]
    }));
  };

  const toggleFaculty = (facultyName: string) => {
    setOpenFaculties(prev => ({ ...prev, [facultyName]: !prev[facultyName] }));
  };

  const removeElective = (semester: number, id: string) => {
    setNewElectiveCourses(previous => ({
      ...previous, [semester]: previous[semester].filter(course => course.id !== id),
    }));
    setCourseEdits(previous => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    setGrades(previous => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
  };

  const calculateSPA = (courses: Course[], semesterIndex: number) => {
    let totalPoints = 0;
    let totalCredits = 0;

    for (const c of courses) {
      const g = grades[c.id];
      const p = gradePoints[g];
      if (p !== undefined) {
        totalPoints += p * c.credits;
        totalCredits += c.credits;
      }
    }

    const newCourses = newElectiveCourses[semesterIndex] || [];
    for (const c of newCourses) {
      const g = grades[c.id];
      const p = gradePoints[g];
      if (p !== undefined) {
        totalPoints += p * c.credits;
        totalCredits += c.credits;
      }
    }

    return totalCredits === 0 ? "0.00" : (totalPoints / totalCredits).toFixed(2);
  };

  const calculateTotalGPA = () => {
    if (!appData || !selectedDeptId) return "0.00";
    const allSemesters = curriculum.semesters;

    let totalPoints = 0;
    let totalCredits = 0;

    allSemesters.forEach((semester, semesterIndex) => {
      semester.forEach(c => {
        const currentGrade = grades[c.id];
        const g = gradePoints[currentGrade] !== undefined ? currentGrade : repeatMode[c.id] ? oldGrades[c.id] : currentGrade;
        const p = gradePoints[g];
        if (p !== undefined) {
          totalPoints += p * c.credits;
          totalCredits += c.credits;
        }
      });

      const newCourses = newElectiveCourses[semesterIndex] || [];
      newCourses.forEach(c => {
        const currentGrade = grades[c.id];
        const g = gradePoints[currentGrade] !== undefined ? currentGrade : repeatMode[c.id] ? oldGrades[c.id] : currentGrade;
        const p = gradePoints[g];
        if (p !== undefined) {
          totalPoints += p * c.credits;
          totalCredits += c.credits;
        }
      });
    });

    return totalCredits === 0 ? "0.00" : (totalPoints / totalCredits).toFixed(2);
  };

  const currentProgram = selectedDeptId && appData ? curriculum.semesters : [];
  const selectedDeptName = departmentName(appData, selectedDeptId);

  const totalGPA = calculateTotalGPA();

  return (
    <div className="app-container">
      <SiteNav />
      <header className="top-header">
        <div className="header-content">
          <div className="logo-section">
            <div className="title-group">
              <h1>GPA Hesaplayıcı</h1>
              <span>{selectedDeptName || "Bölüm Seçiniz"}</span>
            </div>
          </div>
          <div className="header-right-area">
            <input
              className="search-box"
              type="text"
              placeholder="Bölüm ara…"
              aria-label="Bölüm ara"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <div className="total-gpa-card">
              <div className="gpa-label">Genel GPA</div>
              <div className="gpa-value">{totalGPA}</div>
            </div>
          </div>
        </div>
      </header>

      <div className="main-layout">
        {loadError && <p role="alert">Bölüm verileri yüklenemedi. Lütfen sayfayı yenileyin.</p>}
        <aside className="sidebar">
          <h3>Fakülteler</h3>
          <div className="faculty-list">
            {searchTerm ? (
              <ul className="dept-list">
                {appData?.fakulteler.flatMap(f => f.bolumler)
                  .filter(d => foldSearch(d.name).includes(foldSearch(searchTerm.trim())))
                  .map(dept => (
                    <li key={dept.id}>
                      <button
                        className={selectedDeptId === dept.id ? "active" : ""}
                        onClick={() => { selectDept(dept.id); }}
                      >
                        {dept.name}
                      </button>
                    </li>
                  ))
                }
              </ul>
            ) : (
              appData?.fakulteler.map(fac => (
                <div key={fac.ad} className="faculty-group">
                  <button
                    className={`faculty-btn ${openFaculties[fac.ad] ? 'open' : ''}`}
                    onClick={() => toggleFaculty(fac.ad)}
                  >
                    {fac.ad}
                    <span className="arrow">▼</span>
                  </button>

                  {openFaculties[fac.ad] && (
                    <ul className="dept-list sub-list">
                      {fac.bolumler.map(dept => (
                        <li key={dept.id}>
                          <button
                            className={selectedDeptId === dept.id ? "active" : ""}
                            onClick={() => { selectDept(dept.id); }}
                          >
                            {dept.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>

        <main className="content-area">
          <p className="grade-save-note" role="status">{storageError ? saveError : saveHint}</p>
          {!selectedDeptId ? (
            <div className="gpa-empty">
              <span aria-hidden="true">🧮</span>
              <h2>Bölümünü seç</h2>
              <p>Fakülte listesinden bölümünü seçtiğinde müfredatın dönem dönem gelir; notlarını girdikçe ortalaman hesaplanır.</p>
            </div>
          ) : (
            <>
              <CurriculumVersionBar {...curriculum} />
              <TranscriptImport data={appData} dept={selectedDeptId} onSelectDept={selectDept} />
              <div className="catalog-grid">
                {currentProgram && currentProgram.length > 0 ? (
                  currentProgram.map((semesterCourses, index) => {
                    const semesterNo = index + 1;
                    const spa = calculateSPA(semesterCourses, index);

                    return (
                      <div className="semester-block" key={index}>
                        <h3 className="semester-header">
                          {semesterNo === 1 ? "Birinci" : semesterNo === 2 ? "İkinci" :
                            semesterNo === 3 ? "Üçüncü" : semesterNo === 4 ? "Dördüncü" :
                              semesterNo === 5 ? "Beşinci" : semesterNo === 6 ? "Altıncı" :
                                semesterNo === 7 ? "Yedinci" : "Sekizinci"} Dönem
                        </h3>
                        <div className="table-row header-row">
                          <div className="col-code"></div>
                          <div className="col-name"></div>
                          <div className="col-credits">Kredi</div>
                          <div className="col-grade">Not</div>
                        </div>
                        <div className="course-list">
                          {semesterCourses.map(course => (
                            <div key={course.id}>
                              <div className="table-row">
                                <div className="col-code">
                                  {course.type === 'select' ? (
                                    <select className="clean-select" value={courseEdits[course.id]?.code ?? ''} onChange={(e) => handleCourseSelect(course.id, e.target.value)}>
                                      <option value="">{course.code}</option>
                                      {course.options?.map(o => <option key={o} value={o}>{o}</option>)}
                                    </select>
                                  ) : <CourseCode course={course} />}
                                </div>
                                <div className="col-name">
                                  {course.type === 'customInput' ? (
                                    <input className="clean-input" value={courseEdits[course.id]?.name ?? ''} placeholder={course.name} onChange={(e) => handleNameChange(course.id, e.target.value)} />
                                  ) : course.name}
                                </div>
                                <div className="col-credits">{course.credits}</div>
                                <div className="col-grade">
                                  <div className="grade-with-repeat">
                                    <button
                                      className={`repeat-btn${repeatMode[course.id] ? ' repeat-active' : ''}`}
                                      onClick={() => toggleRepeat(course.id)}
                                      aria-label={`${course.code} tekrar dersi`}
                                      aria-pressed={!!repeatMode[course.id]}
                                      title="Tekrar Al"
                                    >🔁</button>
                                    <select
                                      className="grade-dropdown"
                                      aria-label={`${course.code || course.name || 'Ek ders'} notu`} value={grades[course.id] || ''}
                                      onChange={(e) => handleGradeChange(course.id, e.target.value)}
                                      style={{ color: grades[course.id] && grades[course.id] !== '-' ? '#00aeef' : '#999' }}
                                    >
                                      {gradeOptions.map(o => <option key={o} value={o}>{o || '–'}</option>)}
                                    </select>
                                  </div>
                                </div>
                              </div>
                              {repeatMode[course.id] && (
                                <div className="repeat-row">
                                  <span className="repeat-label">Eski Not (yeni not seçilene kadar genel ortalamada):</span>
                                  <select
                                    className="grade-dropdown old-grade-dropdown"
                                    aria-label={`${course.code} eski notu`} value={oldGrades[course.id] || ''}
                                    onChange={(e) => handleOldGradeChange(course.id, e.target.value)}
                                    style={{ color: oldGrades[course.id] && oldGrades[course.id] !== '-' ? '#ff7043' : '#999' }}
                                  >
                                    {gradeOptions.map(o => <option key={o} value={o}>{o || '–'}</option>)}
                                  </select>
                                  <span className="repeat-label">→ Yeni Not: <strong style={{ color: '#00aeef' }}>{grades[course.id] || '-'}</strong></span>
                                </div>
                              )}
                            </div>
                          ))}
                          {(newElectiveCourses[index] || []).map(course => (
                            <div className="table-row" key={course.id}>
                              <div className="col-code">
                                <input
                                  className="clean-input"
                                  aria-label="Ek ders kodu"
                                  value={course.code}
                                  placeholder="Kod"
                                  onChange={(e) => {
                                    const newValue = e.target.value;
                                    setNewElectiveCourses(prev => ({
                                      ...prev,
                                      [index]: prev[index].map(c => c.id === course.id ? { ...c, code: newValue } : c)
                                    }));
                                  }}
                                />
                              </div>
                              <div className="col-name">
                                <input
                                  className="clean-input"
                                  aria-label="Ek ders adı"
                                  placeholder="Ders Adı"
                                  value={courseEdits[course.id]?.name ?? ''}
                                  onChange={(e) => handleNameChange(course.id, e.target.value)}
                                />
                              </div>
                              <div className="col-credits">
                                <input
                                  type="number"
                                  className="clean-input credits-input"
                                  aria-label="Ek ders kredisi"
                                  value={course.credits || ''}
                                  placeholder="0"
                                  min="0"
                                  max="10"
                                  onChange={(e) => {
                                    const newValue = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                                    setNewElectiveCourses(prev => ({
                                      ...prev,
                                      [index]: prev[index].map(c => c.id === course.id ? { ...c, credits: newValue } : c)
                                    }));
                                  }}
                                />
                              </div>
                              <div className="col-grade">
                                <div className="grade-with-repeat">
                                  <button className="repeat-btn" aria-label={`${course.code || 'Ek ders'} satırını kaldır`}
                                    onClick={() => removeElective(index, course.id)} title="Ek dersi kaldır">×</button>
                                  <select className="grade-dropdown" aria-label={`${course.code || course.name || 'Ek ders'} notu`}
                                    value={grades[course.id] || ''} onChange={(e) => handleGradeChange(course.id, e.target.value)}
                                    style={{ color: grades[course.id] ? '#00aeef' : '#999' }}>
                                    {gradeOptions.map(o => <option key={o} value={o}>{o || '–'}</option>)}
                                  </select>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div style={{ padding: '12px 0', borderTop: '1px solid #e0e0e0' }}>
                          <button
                            onClick={() => addNewElectiveCourse(index)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#00aeef',
                              cursor: 'pointer',
                              fontSize: '14px',
                              fontWeight: '600',
                              padding: '8px 0',
                              textDecoration: 'underline',
                              transition: 'color 0.2s'
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.color = '#0088cc')}
                            onMouseLeave={(e) => (e.currentTarget.style.color = '#00aeef')}
                          >
                            + Yeni Ders Ekle
                          </button>
                        </div>
                        <div className="table-row total-row">
                          <div className="col-code"></div>
                          <div className="col-name" style={{ textAlign: 'right', paddingRight: '10px', color: '#00aeef', fontWeight: 'bold' }}>SPA:</div>
                          <div className="col-credits"></div>
                          <div className="col-grade spa-text">{spa}</div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "40px", color: "#999" }}>
                    Bu bölümün ders programı henüz eklenmemiştir.
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function CourseCode({ course }: { course: Course }) {
  return (
    <>
      <span className="course-code-main">{course.code}</span>
      {course.oldCodes?.length ? <span className="course-code-note" title="Bu ders daha önce bu kodla açılıyordu">eski kod: {course.oldCodes.join(', ')}</span> : null}
      {course.equivalents?.length ? <span className="course-code-note" title="Bölümün kabul ettiği eşdeğer ders">eşdeğer: {course.equivalents.join(', ')}</span> : null}
    </>
  );
}
