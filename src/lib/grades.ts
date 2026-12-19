/** Boğaziçi letter grades and their points; the only place the scale is written down. */
export const GRADE_POINTS: Readonly<Record<string, number>> = Object.freeze({
  AA: 4, BA: 3.5, BB: 3, CB: 2.5, CC: 2, DC: 1.5, DD: 1, FF: 0,
});

/** Letter grades, best first, as offered in grade pickers. */
export const LETTER_GRADES = Object.keys(GRADE_POINTS);

export const isLetterGrade = (grade: string | undefined): grade is string =>
  grade !== undefined && Object.hasOwn(GRADE_POINTS, grade);

export interface GradedCredit {
  grade?: string;
  credits: number;
}

/** Credit-weighted average of the items that carry a letter grade; 0 when none do. */
export function weightedGpa(items: Iterable<GradedCredit>) {
  let points = 0;
  let credits = 0;
  for (const { grade, credits: weight } of items) {
    if (!isLetterGrade(grade)) continue;
    points += GRADE_POINTS[grade] * weight;
    credits += weight;
  }
  return credits ? points / credits : 0;
}

export const formatGpa = (gpa: number) => gpa.toFixed(2);
