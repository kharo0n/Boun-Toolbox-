import { foldSearch } from './lib/text';
import { useState } from 'react';
import { useGradeDepartment, useGrades, useCoursePool, useAssignments, saveHint, saveError } from './lib/gradeStorage';
import type { Course } from './lib/gradeStorage';
import { departmentName } from './lib/curriculum';
import { useAppData, useCurriculum } from './lib/useCurriculum';
import SiteNav from './components/SiteNav';
import CurriculumVersionBar from './components/CurriculumVersionBar';
import TranscriptImport from './components/TranscriptImport';
import './CurriculumGPA.css';

const gradePoints: Record<string, number> = {
    AA: 4.0, BA: 3.5, BB: 3.0, CB: 2.5, CC: 2.0, DC: 1.5, DD: 1.0, FF: 0.0,
};

const gradeOptions = ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF'];

const GRADE_COLORS: Record<string, { bg: string; text: string }> = {
    AA: { bg: '#1b5e20', text: '#fff' },
    BA: { bg: '#2e7d32', text: '#fff' },
    BB: { bg: '#388e3c', text: '#fff' },
    CB: { bg: '#1a237e', text: '#fff' },
    CC: { bg: '#283593', text: '#fff' },
    DC: { bg: '#303f9f', text: '#fff' },
    DD: { bg: '#0d47a1', text: '#fff' },
    FF: { bg: '#b71c1c', text: '#fff' },
};



export default function CurriculumGPA() {
    const { appData, loadError } = useAppData();
    const { selectedDeptId, setSelectedDeptId, storageError } = useGradeDepartment();
    const [openFaculties, setOpenFaculties] = useState<Record<string, boolean>>({});
    const [searchTerm, setSearchTerm] = useState('');
    const [grades, setGrades] = useGrades(selectedDeptId); // fixed course grades
    const [coursePool, setCoursePool] = useCoursePool();
    const [slotAssignments, setSlotAssignments] = useAssignments(selectedDeptId); // slotCourseId -> poolCourse.id
    const [newCode, setNewCode] = useState('');
    const [newGrade, setNewGrade] = useState('AA');
    const [newCredits, setNewCredits] = useState(3);
    const [draggedId, setDraggedId] = useState<string | null>(null);
    const [dragging, setDragging] = useState(false);

    const curriculum = useCurriculum(appData, selectedDeptId);

    const toggleFaculty = (name: string) =>
        setOpenFaculties(prev => ({ ...prev, [name]: !prev[name] }));

    const selectDept = (id: string) => {
        setSelectedDeptId(id);
        // On a phone the faculty list sits above the curriculum; bring the chosen programme into view.
        if (window.matchMedia('(max-width: 900px)').matches) window.setTimeout(() => document.querySelector('.curric-grid-area')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    };

    /* ── GPA CALCULATION ── */
    const calculateGPA = () => {
        if (!appData || !selectedDeptId) return '0.00';
        const allSemesters = curriculum.semesters;
        let totalPoints = 0, totalCredits = 0;

        allSemesters.forEach(semester => {
            semester.forEach(course => {
                if (course.type === 'fixed') {
                    const p = gradePoints[grades[course.id]];
                    if (p !== undefined) { totalPoints += p * course.credits; totalCredits += course.credits; }
                } else {
                    const pc = coursePool.find(c => c.id === slotAssignments[course.id]);
                    if (pc) {
                        const p = gradePoints[pc.grade];
                        if (p !== undefined) { totalPoints += p * pc.credits; totalCredits += pc.credits; }
                    }
                }
            });
        });

        return totalCredits === 0 ? '0.00' : (totalPoints / totalCredits).toFixed(2);
    };

    /* ── POOL ── */
    const addToPool = () => {
        if (!newCode.trim() || !Number.isFinite(newCredits) || newCredits < 0 || newCredits > 10) return;
        setCoursePool(prev => [...prev, {
            id: `pool-${crypto.randomUUID()}`,
            code: newCode.trim().toUpperCase(),
            grade: newGrade,
            credits: newCredits,
        }]);
        setNewCode('');
    };

    const removeFromPool = (id: string) => {
        setCoursePool(prev => prev.filter(c => c.id !== id));
        setSlotAssignments(prev => {
            const next = { ...prev };
            Object.keys(next).forEach(k => { if (next[k] === id) delete next[k]; });
            return next;
        });
    };

    /* ── DRAG & DROP ── */
    const assignSlot = (slotId: string, poolId: string) => {
        setSlotAssignments(previous => {
            const next = { ...previous };
            delete next[slotId];
            for (const slot of Object.keys(next)) {
                if (next[slot] === poolId) delete next[slot];
            }
            if (poolId) next[slotId] = poolId;
            return next;
        });
    };

    const handleSlotDrop = (slotId: string, e: React.DragEvent) => {
        e.preventDefault();
        if (!draggedId) return;
        assignSlot(slotId, draggedId);
        setDraggedId(null);
        setDragging(false);
    };

    const handleSlotDragStart = (poolId: string) => {
        setDraggedId(poolId);
        setDragging(true);
    };
    const handleDragEnd = () => { setDraggedId(null); setDragging(false); };

    /* ── UTILS ── */
    const getDeptName = () => departmentName(appData, selectedDeptId);

    const groupRows = (courses: Course[]): Course[][] => {
        const rows: Course[][] = [];
        for (let i = 0; i < courses.length; i += 3) rows.push(courses.slice(i, i + 3));
        return rows;
    };

    const currentProgram = selectedDeptId && appData ? curriculum.semesters : null;
    const gpa = calculateGPA();
    const assignedIds = new Set(Object.values(slotAssignments));
    const availablePool = coursePool.filter(course => !assignedIds.has(course.id));

    return (
        <div className="curric-container">
            <SiteNav />
            {/* HEADER */}
            <header className="curric-header">
                <div className="curric-header-left">
                    <h1>Curriculum GPA</h1>
                    {selectedDeptId && <span className="curric-dept-name">{getDeptName()}</span>}
                </div>
                <div className="curric-gpa-card">
                    <div className="curric-gpa-label">CURRICULUM GPA</div>
                    <div className="curric-gpa-value">{gpa}</div>
                </div>
            </header>

            <div className="curric-layout">
                {loadError && <p role="alert">Bölüm verileri yüklenemedi. Lütfen sayfayı yenileyin.</p>}
                {/* SIDEBAR */}
                <aside className="curric-sidebar">
                    <h3>Fakülteler</h3>
                    <input
                        className="curric-search"
                        aria-label="Bölüm ara"
                        placeholder="Bölüm ara…"
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                    />
                    <div className="curric-faculty-list">
                        {searchTerm ? (
                            <ul className="curric-dept-list">
                                {appData?.fakulteler.flatMap(f => f.bolumler)
                                    .filter(d => foldSearch(d.name).includes(foldSearch(searchTerm.trim())))
                                    .map(dept => (
                                        <li key={dept.id}>
                                            <button
                                                className={selectedDeptId === dept.id ? 'active' : ''}
                                                onClick={() => selectDept(dept.id)}
                                            >{dept.name}</button>
                                        </li>
                                    ))}
                            </ul>
                        ) : (
                            appData?.fakulteler.map(fac => (
                                <div key={fac.ad} className="curric-faculty-group">
                                    <button
                                        className={`curric-faculty-btn ${openFaculties[fac.ad] ? 'open' : ''}`}
                                        onClick={() => toggleFaculty(fac.ad)}
                                    >
                                        {fac.ad} <span className="arrow">▼</span>
                                    </button>
                                    {openFaculties[fac.ad] && (
                                        <ul className="curric-dept-list curric-sub-list">
                                            {fac.bolumler.map(dept => (
                                                <li key={dept.id}>
                                                    <button
                                                        className={selectedDeptId === dept.id ? 'active' : ''}
                                                        onClick={() => selectDept(dept.id)}
                                                    >{dept.name}</button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </aside>

                {/* MAIN GRID */}
                <main className="curric-grid-area">
                    <p className="grade-save-note" role="status">{storageError ? saveError : saveHint}</p>
                    {selectedDeptId && <CurriculumVersionBar {...curriculum} />}
                    {selectedDeptId && <TranscriptImport data={appData} dept={selectedDeptId} onSelectDept={selectDept} />}
                    {!selectedDeptId ? (
                        <div className="curric-placeholder">
                            <span>📋</span>
                            <p>Fakülte listesinden bölümünü seç; müfredatın burada açılır.</p>
                        </div>
                    ) : !currentProgram || currentProgram.length === 0 ? (
                        <div className="curric-placeholder"><p>Bu bölümün programı henüz eklenmemiştir.</p></div>
                    ) : (
                        currentProgram.map((semCourses, semIdx) => (
                            <div key={semIdx} className="curric-semester">
                                <div className="curric-sem-header">{semIdx + 1}. Dönem</div>
                                <div className="curric-sem-grid">
                                    {groupRows(semCourses).map((row, rIdx) => (
                                        <div key={rIdx} className="curric-row">
                                            {row.map(course => {
                                                const isElective = course.type !== 'fixed';
                                                const grade = !isElective ? grades[course.id] : undefined;
                                                const assignedPc = isElective ? coursePool.find(c => c.id === slotAssignments[course.id]) : undefined;
                                                const colorStyle = grade && GRADE_COLORS[grade]
                                                    ? { backgroundColor: GRADE_COLORS[grade].bg, color: GRADE_COLORS[grade].text }
                                                    : {};
                                                const assignedColorStyle = assignedPc && GRADE_COLORS[assignedPc.grade]
                                                    ? { backgroundColor: GRADE_COLORS[assignedPc.grade].bg, color: '#fff' }
                                                    : {};

                                                return (
                                                    <div key={course.id} className="curric-pair">
                                                        <div className="curric-label" title={[course.oldCodes?.length ? `eski kod: ${course.oldCodes.join(', ')}` : '', course.equivalents?.length ? `eşdeğer: ${course.equivalents.join(', ')}` : ''].filter(Boolean).join(' · ') || undefined}>
                                                            {isElective
                                                                ? (course.type === 'select' && course.options
                                                                    ? course.options[0]?.split(' ')[0] || 'ELEC.'
                                                                    : course.code || 'ELEC.')
                                                                : course.code
                                                            }
                                                            {course.oldCodes?.length ? <span className="course-code-note">eski: {course.oldCodes.join(', ')}</span> : null}
                                                        </div>

                                                        {isElective ? (
                                                            /* ELECTIVE DROP SLOT */
                                                            <div
                                                                className={`curric-box elective-slot ${dragging ? 'droppable' : ''} ${assignedPc ? 'filled' : 'empty'}`}
                                                                onDragOver={e => e.preventDefault()}
                                                                onDrop={e => handleSlotDrop(course.id, e)}
                                                                draggable={!!assignedPc}
                                                                onDragEnd={handleDragEnd}
                                                                onDragStart={assignedPc ? () => handleSlotDragStart(assignedPc.id) : undefined}
                                                                style={assignedPc ? assignedColorStyle : {}}
                                                            >
                                                                {assignedPc
                                                                    ? `${assignedPc.code} [${assignedPc.grade}-${assignedPc.credits}]`
                                                                    : 'Ders seç'}
                                                                {!assignedPc && <select
                                                                    className="curric-grade-overlay"
                                                                    aria-label={`${course.code} için havuzdan ders seç`}
                                                                    value=""
                                                                    onChange={e => assignSlot(course.id, e.target.value)}
                                                                >
                                                                    <option value="">{coursePool.length ? 'Atama yok' : 'Önce havuza ders ekle'}</option>
                                                                    {availablePool.map(pc =>
                                                                        <option key={pc.id} value={pc.id}>{pc.code} · {pc.grade} · {pc.credits} kredi</option>
                                                                    )}
                                                                </select>}
                                                                {assignedPc && <button
                                                                    type="button"
                                                                    aria-label={`${assignedPc.code} atamasını kaldır`}
                                                                    className="assignment-remove"
                                                                    onClick={() => setSlotAssignments(prev => {
                                                                        const next = { ...prev }; delete next[course.id]; return next;
                                                                    })}
                                                                >×</button>}
                                                            </div>
                                                        ) : (
                                                            /* FIXED COURSE BOX */
                                                            <div
                                                                className={`curric-box fixed-course ${grade ? 'graded' : 'ungraded'}`}
                                                                style={colorStyle}
                                                            >
                                                                <span className="curric-box-text">
                                                                    {grade ? `${course.code} [${grade}-${course.credits}]` : 'Not seç'}
                                                                </span>
                                                                <select
                                                                    className="curric-grade-overlay"
                                                                    aria-label={`${course.code} notu`}
                                                                    value={grade || ''}
                                                                    onChange={e => setGrades(prev => ({ ...prev, [course.id]: e.target.value }))}
                                                                >
                                                                    <option value="">-</option>
                                                                    {gradeOptions.map(g => <option key={g} value={g}>{g}</option>)}
                                                                </select>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))
                    )}
                </main>

                {/* COURSES PANEL */}
                <aside className="courses-panel">
                    <h3>Ders havuzu</h3>

                    {/* Add Course Form */}
                    <div className="pool-form">
                        <input
                            aria-label="Havuz ders kodu"
                            className="pool-code-input"
                            placeholder="Ders Kodu"
                            value={newCode}
                            onChange={e => setNewCode(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && addToPool()}
                        />
                        <div className="pool-form-row">
                            <select aria-label="Havuz ders notu" value={newGrade} onChange={e => setNewGrade(e.target.value)} className="pool-grade-select">
                                {gradeOptions.map(g => <option key={g} value={g}>{g}</option>)}
                            </select>
                            <input
                                type="number" min="0" max="10"
                                aria-label="Havuz ders kredisi"
                                value={newCredits}
                                onChange={e => setNewCredits(Math.min(10, Math.max(0, Number(e.target.value) || 0)))}
                                className="pool-credits-input"
                            />
                            <button aria-label="Havuza ekle" onClick={addToPool} className="pool-add-btn">+</button>
                        </div>
                    </div>

                    <div className="pool-hint">Dersi havuza ekle. Seçmeli ders kutusundan seçebilir veya kutuya sürükleyebilirsin.</div>

                    {/* Pool List */}
                    <div className="pool-list">
                        {coursePool.length === 0 && (
                            <div className="pool-empty">Henüz ders eklemediniz</div>
                        )}
                        {coursePool.map(pc => {
                            const isAssigned = assignedIds.has(pc.id);
                            const cs = GRADE_COLORS[pc.grade] || { bg: '#9e9e9e', text: '#fff' };
                            return (
                                <div
                                    key={pc.id}
                                    className={`pool-item ${isAssigned ? 'pool-assigned' : ''}`}
                                    draggable={!isAssigned}
                                    onDragStart={() => { setDraggedId(pc.id); setDragging(true); }}
                                    onDragEnd={() => { setDragging(false); if (!Object.values(slotAssignments).includes(pc.id)) setDraggedId(null); }}
                                    style={{ backgroundColor: cs.bg, color: cs.text, opacity: isAssigned ? 0.55 : 1 }}
                                >
                                    <span className="pool-item-text">{pc.code} [{pc.grade}-{pc.credits}]</span>
                                    <button aria-label={`${pc.code} dersini havuzdan kaldır`} className="pool-remove-btn" onClick={() => removeFromPool(pc.id)}>×</button>
                                </div>
                            );
                        })}
                    </div>
                </aside>
            </div>
        </div>
    );
}
