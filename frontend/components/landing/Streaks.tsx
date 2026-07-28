import type { ReactNode } from "react";

type Rung = {
  day: string;
  emphasized?: boolean;
  body: ReactNode;
};

const RUNGS: readonly Rung[] = [
  {
    day: "Day 7",
    body: (
      <>
        <strong>Entry</strong> into the weekly sponsored prize pool
      </>
    ),
  },
  {
    day: "Day 14",
    body: (
      <>
        <strong>Streak shield</strong> — one missed day forgiven
      </>
    ),
  },
  {
    day: "Day 30",
    emphasized: true,
    body: (
      <>
        <strong>Free Emergency Transfer Token</strong> — rescue a flagged player
        any day, even matchday
      </>
    ),
  },
];

export function Streaks() {
  return (
    <section id="streak" className="section">
      <div className="wrap streak-grid">
        <div>
          <p className="sec-kicker">Loyalty pays</p>
          <h2 className="sec-title display">Your streak is money</h2>
          <p className="sec-sub">
            Show up daily and the game rewards you with real perks — including
            the Emergency Transfer Token, the item that saves your fantasy
            gameweek when your star player gets injured before kickoff.
          </p>
        </div>
        <div className="ladder">
          {RUNGS.map((rung) => (
            <div
              className={rung.emphasized ? "rung big" : "rung"}
              key={rung.day}
            >
              <span className="day">{rung.day}</span>
              <p>{rung.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
