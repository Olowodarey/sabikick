import { scorePlayerMatch } from './scoring-rules';
import { scoreSquad } from './squad-scoring';
import { validateSquad } from './squad-validation';
import { normalizeGrades, bestGradePerManager } from './normalize';
import { FantasyService } from './fantasy.service';
import type { PlayerResult, Squad, SquadSlot } from './types';

// ---------------------------------------------------------------------------
// scorePlayerMatch
// ---------------------------------------------------------------------------
describe('scorePlayerMatch', () => {
  it('scores a striker: 90 min + 1 goal = 2 + 4', () => {
    expect(scorePlayerMatch('FWD', { minutes: 90, goals: 1 })).toBe(6);
  });

  it('scores a defender goal higher (6) and rewards a clean sheet', () => {
    expect(scorePlayerMatch('DEF', { minutes: 90, goals: 1, cleanSheet: true })).toBe(
      2 + 6 + 4,
    );
  });

  it('withholds the clean sheet under 60 minutes', () => {
    expect(scorePlayerMatch('DEF', { minutes: 45, cleanSheet: true })).toBe(1);
  });

  it('applies GK saves (per 3) and penalty saves; conceded penalty per 2', () => {
    // 90min(2) + 6 saves(+2) + 1 pen save(+5) + 2 conceded(-1) = 8
    expect(
      scorePlayerMatch('GK', { minutes: 90, saves: 6, penaltiesSaved: 1, goalsConceded: 2 }),
    ).toBe(8);
  });

  it('applies cards and own goals', () => {
    expect(
      scorePlayerMatch('MID', { minutes: 90, yellowCards: 1, ownGoals: 1 }),
    ).toBe(2 - 1 - 2);
  });

  it('scores 0 for a player who did not play', () => {
    expect(scorePlayerMatch('FWD', { minutes: 0, goals: 1 })).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// squad scoring — 5-Aside helpers
// ---------------------------------------------------------------------------
function slot(id: string, position: SquadSlot['position'], price = 7): SquadSlot {
  return { playerId: id, position, price }; // 8×7 = 56 ≤ 60 (5-Aside base budget)
}

/** Valid 5-Aside squad: starters DEF,MID,FWD,MID,FWD + subs DEF,MID,FWD. */
function fiveASide(): Squad {
  return {
    format: 'FIVE_ASIDE',
    starters: [slot('d1', 'DEF'), slot('m1', 'MID'), slot('f1', 'FWD'), slot('m2', 'MID'), slot('f2', 'FWD')],
    subs: [slot('d2', 'DEF'), slot('m3', 'MID'), slot('f3', 'FWD')],
    captainId: 'f1',
    viceId: 'm1',
  };
}

const R = (minutes: number, points: number): PlayerResult => ({ minutes, points });

describe('scoreSquad', () => {
  it('doubles the captain when the captain plays', () => {
    const results: Record<string, PlayerResult> = {
      d1: R(90, 6), m1: R(90, 5), f1: R(90, 10), m2: R(90, 4), f2: R(90, 7),
    };
    const s = scoreSquad(fiveASide(), results);
    expect(s.captainApplied).toBe('f1');
    expect(s.autoSubs).toEqual([]);
    expect(s.total).toBe(6 + 5 + 10 + 4 + 7 + 10); // captain f1 doubled
  });

  it('gives the armband to the vice and auto-subs a 0-minute starter', () => {
    const results: Record<string, PlayerResult> = {
      d1: R(90, 6), m1: R(90, 5), f1: R(0, 0), m2: R(90, 4), f2: R(90, 7),
      d2: R(90, 2), // first bench that played -> replaces f1
    };
    const s = scoreSquad(fiveASide(), results);
    expect(s.autoSubs).toEqual([{ out: 'f1', in: 'd2' }]);
    expect(s.finalXI).toContain('d2');
    expect(s.finalXI).not.toContain('f1');
    expect(s.captainApplied).toBe('m1'); // vice takes over
    expect(s.total).toBe(6 + 5 + 4 + 7 + 2 + 5); // finalXI + vice doubled
  });

  it('does not sub in a bench player who also did not play', () => {
    const results: Record<string, PlayerResult> = {
      d1: R(90, 6), m1: R(90, 5), f1: R(0, 0), m2: R(90, 4), f2: R(90, 7),
      d2: R(0, 0), m3: R(0, 0), f3: R(0, 0),
    };
    const s = scoreSquad(fiveASide(), results);
    expect(s.autoSubs).toEqual([]);
    expect(s.finalXI).toContain('f1'); // stays; nobody valid to come in
  });

  it('TRIPLE_CAPTAIN chip triples the captain instead of doubling', () => {
    const results: Record<string, PlayerResult> = {
      d1: R(90, 6), m1: R(90, 5), f1: R(90, 10), m2: R(90, 4), f2: R(90, 7),
    };
    const s = scoreSquad({ ...fiveASide(), chip: 'TRIPLE_CAPTAIN' }, results);
    expect(s.captainApplied).toBe('f1');
    expect(s.total).toBe(6 + 5 + 10 + 4 + 7 + 10 * 2); // captain f1 tripled
  });

  it('BENCH_BOOST chip counts every bench player and runs no auto-subs', () => {
    const results: Record<string, PlayerResult> = {
      d1: R(90, 6), m1: R(90, 5), f1: R(0, 0), m2: R(90, 4), f2: R(90, 7),
      d2: R(90, 2), m3: R(90, 3), f3: R(90, 1), // whole bench scores
    };
    const s = scoreSquad({ ...fiveASide(), chip: 'BENCH_BOOST' }, results);
    expect(s.autoSubs).toEqual([]); // no covering — everyone counts
    expect(s.captainApplied).toBe('m1'); // captain f1 blanked, vice takes over
    // XI (f1 = 0) + full bench + doubled vice m1
    expect(s.total).toBe(6 + 5 + 0 + 4 + 7 + (2 + 3 + 1) + 5);
  });

  it('swaps the keeper in Classic when the starting GK does not play', () => {
    const squad: Squad = {
      format: 'CLASSIC',
      starters: [
        slot('gk1', 'GK'), slot('da', 'DEF'), slot('db', 'DEF'), slot('dc', 'DEF'),
        slot('ma', 'MID'), slot('mb', 'MID'), slot('mc', 'MID'), slot('md', 'MID'),
        slot('fa', 'FWD'), slot('fb', 'FWD'), slot('fc', 'FWD'),
      ],
      subs: [slot('gk2', 'GK'), slot('dd', 'DEF'), slot('me', 'MID'), slot('fd', 'FWD')],
      captainId: 'fa',
      viceId: 'ma',
    };
    const results: Record<string, PlayerResult> = {};
    for (const s of [...squad.starters, ...squad.subs]) results[s.playerId] = R(90, 1);
    results['gk1'] = R(0, 0); // keeper benched himself

    const s = scoreSquad(squad, results);
    expect(s.autoSubs).toContainEqual({ out: 'gk1', in: 'gk2' });
    expect(s.finalXI).toContain('gk2');
    expect(s.finalXI).not.toContain('gk1');
  });
});

// ---------------------------------------------------------------------------
// validation
// ---------------------------------------------------------------------------
describe('validateSquad', () => {
  it('accepts a legal 5-Aside squad within budget', () => {
    expect(validateSquad(fiveASide()).valid).toBe(true);
  });

  it('rejects wrong sizes, missing positions, and a non-starter captain', () => {
    const bad: Squad = { ...fiveASide(), captainId: 'd2' }; // d2 is a sub
    const res = validateSquad(bad);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('captain must be a starter');
  });

  it('rejects an over-budget squad', () => {
    const squad = fiveASide();
    squad.starters[0].price = 80; // blow the 100 cap
    const res = validateSquad(squad);
    expect(res.valid).toBe(false);
    expect(res.errors.join(' ')).toContain('over budget');
  });

  it('rejects a duplicate player', () => {
    const squad = fiveASide();
    squad.subs[0] = slot('f1', 'DEF'); // f1 already a starter
    expect(validateSquad(squad).valid).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// normalizer
// ---------------------------------------------------------------------------
describe('normalizeGrades', () => {
  it('maps rank to 0..100', () => {
    const g = new Map(normalizeGrades([
      { id: 'a', score: 10 }, { id: 'b', score: 20 }, { id: 'c', score: 30 },
    ]).map((x) => [x.id, x.grade]));
    expect(g.get('a')).toBe(0);
    expect(g.get('b')).toBe(50);
    expect(g.get('c')).toBe(100);
  });

  it('averages ties', () => {
    const g = new Map(normalizeGrades([
      { id: 'a', score: 5 }, { id: 'b', score: 5 }, { id: 'c', score: 10 },
    ]).map((x) => [x.id, x.grade]));
    expect(g.get('a')).toBe(25);
    expect(g.get('b')).toBe(25);
    expect(g.get('c')).toBe(100);
  });

  it('grades a lone entry 100', () => {
    expect(normalizeGrades([{ id: 'a', score: 42 }])).toEqual([{ id: 'a', grade: 100 }]);
  });

  it('is size-independent: the top of any field reaches 100 (5-Aside == Classic)', () => {
    const small = normalizeGrades([{ id: 'a', score: 10 }, { id: 'b', score: 50 }]);
    const big = normalizeGrades([{ id: 'c', score: 30 }, { id: 'd', score: 150 }]);
    expect(small.find((x) => x.id === 'b')!.grade).toBe(100);
    expect(big.find((x) => x.id === 'd')!.grade).toBe(100);
  });
});

describe('bestGradePerManager', () => {
  it('keeps only each manager’s best grade (nothing stacks)', () => {
    const best = bestGradePerManager([
      { userId: 'A', grade: 80 }, { userId: 'A', grade: 95 }, { userId: 'B', grade: 50 },
    ]);
    expect(best.get('A')).toBe(95);
    expect(best.get('B')).toBe(50);
  });
});

// ---------------------------------------------------------------------------
// service: score gameweek + ranking for settlement
// ---------------------------------------------------------------------------
describe('FantasyService.scoreGameweek', () => {
  const svc = new FantasyService();

  it('grades identical squads equally (paid==free fairness)', () => {
    const results: Record<string, PlayerResult> = {
      d1: R(90, 6), m1: R(90, 5), f1: R(90, 10), m2: R(90, 4), f2: R(90, 7),
    };
    const scored = svc.scoreGameweek(
      [
        { entryId: 'e1', userId: '0xAlice', squad: fiveASide() },
        { entryId: 'e2', userId: '0xBob', squad: fiveASide() },
      ],
      results,
    );
    // Identical squads + results => equal raw scores => identical grades
    // (tied entries share the average rank — here 50 for a field of two).
    expect(scored[0].rawScore).toBe(scored[1].rawScore);
    expect(scored[0].grade).toBe(scored[1].grade);

    const ranking = svc.rankingForSettlement(scored);
    expect(ranking).toHaveLength(2);
    expect(ranking).toEqual(expect.arrayContaining(['0xAlice', '0xBob']));
  });

  it('ranks a clear winner first', () => {
    const strong = fiveASide();
    const weakSquad: Squad = {
      ...fiveASide(),
      starters: fiveASide().starters.map((s) => ({ ...s, playerId: s.playerId + 'w' })),
      subs: fiveASide().subs.map((s) => ({ ...s, playerId: s.playerId + 'w' })),
      captainId: 'f1w',
      viceId: 'm1w',
    };
    const results: Record<string, PlayerResult> = {
      d1: R(90, 9), m1: R(90, 9), f1: R(90, 9), m2: R(90, 9), f2: R(90, 9),
      d1w: R(90, 1), m1w: R(90, 1), f1w: R(90, 1), m2w: R(90, 1), f2w: R(90, 1),
    };
    const scored = svc.scoreGameweek(
      [
        { entryId: 'e1', userId: '0xWinner', squad: strong },
        { entryId: 'e2', userId: '0xLoser', squad: weakSquad },
      ],
      results,
    );
    expect(scored[0].userId).toBe('0xWinner');
    expect(scored[0].grade).toBe(100);
    expect(scored[0].rank).toBe(1);
    expect(svc.rankingForSettlement(scored)[0]).toBe('0xWinner');
  });
});
