/**
 * The grade normalizer (business doc §3) — the anti-pay-to-win keystone.
 *
 * Within one format's field for one gameweek, every entry's raw score is mapped
 * to a 0–100 grade by its rank (ties share the average rank), so a brilliant
 * 5-Aside week and a brilliant Classic week reach the same ceiling and raw
 * squad-size differences vanish. Free and paid entries are graded on this exact
 * same scale, and only a manager's BEST grade reaches General Points — so paying
 * never buys season points.
 */

export interface GradeInput {
  id: string; // entry id
  score: number; // raw squad score
}

export interface GradeOutput {
  id: string;
  grade: number; // 0..100
}

export function normalizeGrades(entries: GradeInput[]): GradeOutput[] {
  const n = entries.length;
  if (n === 0) return [];
  if (n === 1) return [{ id: entries[0].id, grade: 100 }];

  // Ascending sort; average rank for ties gives a stable percentile.
  const sorted = [...entries].sort((a, b) => a.score - b.score);
  const avgRankByScore = new Map<number, number>();
  let i = 0;
  while (i < n) {
    let j = i;
    while (j < n && sorted[j].score === sorted[i].score) j++;
    // positions i..j-1 (0-indexed) share this score.
    const avgRank = (i + (j - 1)) / 2;
    avgRankByScore.set(sorted[i].score, avgRank);
    i = j;
  }

  return entries.map((e) => ({
    id: e.id,
    grade: (avgRankByScore.get(e.score)! / (n - 1)) * 100,
  }));
}

/**
 * Reduce a set of (manager, grade) pairs — spanning both formats and free/paid
 * entries — to each manager's single BEST grade, which is their fantasy
 * contribution to General Points. Nothing stacks.
 */
export function bestGradePerManager(
  entries: { userId: string; grade: number }[],
): Map<string, number> {
  const best = new Map<string, number>();
  for (const e of entries) {
    const cur = best.get(e.userId);
    if (cur === undefined || e.grade > cur) best.set(e.userId, e.grade);
  }
  return best;
}
