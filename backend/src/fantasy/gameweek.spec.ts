import { GameweekService } from './gameweek.service';
import { FantasyService } from './fantasy.service';
import type { Entry, Position, Squad, SquadSlot } from './types';

function slot(id: string, position: Position): SquadSlot {
  return { playerId: id, position, price: 10 };
}

/** A 5-Aside squad whose player ids are namespaced by a suffix. */
function squad(suffix: string): Squad {
  return {
    format: 'FIVE_ASIDE',
    starters: [
      slot('d1' + suffix, 'DEF'),
      slot('m1' + suffix, 'MID'),
      slot('f1' + suffix, 'FWD'),
      slot('m2' + suffix, 'MID'),
      slot('f2' + suffix, 'FWD'),
    ],
    subs: [slot('d2' + suffix, 'DEF'), slot('m3' + suffix, 'MID'), slot('f3' + suffix, 'FWD')],
    captainId: 'f1' + suffix,
    viceId: 'm1' + suffix,
  };
}

describe('GameweekService', () => {
  it('recordResults computes points from the catalog position, not input', async () => {
    const upsertResults = jest.fn().mockResolvedValue(1);
    const store = {
      getPlayersByIds: jest
        .fn()
        .mockResolvedValue(new Map([['p1', { id: 'p1', position: 'FWD', price: 10 }]])),
      upsertResults,
    } as any;

    const svc = new GameweekService(store, new FantasyService(), {} as any);
    await svc.recordResults(3, [{ playerId: 'p1', stats: { minutes: 90, goals: 1 } }]);

    const rows = upsertResults.mock.calls[0][1];
    expect(rows[0]).toMatchObject({ playerId: 'p1', minutes: 90, points: 6 }); // FWD goal = 2 + 4
  });

  it('recordResults rejects unknown players', async () => {
    const store = { getPlayersByIds: jest.fn().mockResolvedValue(new Map()) } as any;
    const svc = new GameweekService(store, new FantasyService(), {} as any);
    await expect(
      svc.recordResults(3, [{ playerId: 'ghost', stats: { minutes: 90 } }]),
    ).rejects.toThrow(/Unknown player/);
  });

  it('settlePool scores the field and hands the ranked addresses to settlement', async () => {
    const entries: Entry[] = [
      { entryId: 'eA', userId: '0xAAA', squad: squad('A') },
      { entryId: 'eB', userId: '0xBBB', squad: squad('B') },
    ];
    // B's players outscore A's, so B should rank first.
    const results: Record<string, { points: number; minutes: number }> = {};
    for (const s of entries[0].squad.starters) results[s.playerId] = { minutes: 90, points: 1 };
    for (const s of entries[1].squad.starters) results[s.playerId] = { minutes: 90, points: 9 };

    const settle = jest.fn().mockResolvedValue({ poolId: 7, merkleRoot: '0x', prizePool: '0', winnerCount: 2, entrantCount: 2, finalizedTx: null });
    const store = {
      getField: jest.fn().mockResolvedValue(entries),
      getResults: jest.fn().mockResolvedValue(results),
    } as any;

    const svc = new GameweekService(store, new FantasyService(), { settle } as any);
    await svc.settlePool(5, 'FIVE_ASIDE', 7);

    expect(store.getField).toHaveBeenCalledWith(5, 'FIVE_ASIDE');
    expect(settle).toHaveBeenCalledTimes(1);
    const [poolId, ranking] = settle.mock.calls[0];
    expect(poolId).toBe(7);
    expect(ranking).toEqual(['0xBBB', '0xAAA']); // winner first
  });

  it('settlePool refuses an empty field', async () => {
    const store = {
      getField: jest.fn().mockResolvedValue([]),
      getResults: jest.fn().mockResolvedValue({}),
    } as any;
    const svc = new GameweekService(store, new FantasyService(), { settle: jest.fn() } as any);
    await expect(svc.settlePool(5, 'CLASSIC', 1)).rejects.toThrow(/No entries/);
  });
});
