const BETTING: readonly string[] = [
  "You play against the house — it wins when you lose",
  "Withdrawal delays and payout disputes",
  "High minimum stakes",
  "Pure chance decides one bet",
];

const SABIKICK: readonly string[] = [
  "You play against other fans — best knowledge wins",
  "Instant payouts by smart contract, no middleman",
  "Play free, or compete from $0.10",
  "Skill across a full slate decides the leaderboard",
];

export function FairPlay() {
  return (
    <section className="vs section" id="fair">
      <div className="wrap">
        <p className="sec-kicker">Skill game, not betting</p>
        <h2 className="sec-title display">The pot belongs to the players</h2>
        <p className="sec-sub">
          Betting apps profit when you lose. SabiKick is peer-to-peer:
          everybody&apos;s entry goes into one pot, a small transparent fee keeps
          the lights on, and the smart contract pays the best players
          automatically. Nobody can hold your money.
        </p>
        <div className="vs-grid">
          <div className="vs-col bad">
            <h3>Betting apps</h3>
            {BETTING.map((item) => (
              <div className="vs-row" key={item}>
                <span className="mark" aria-hidden="true">
                  ✕
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>
          <div className="vs-col good">
            <h3>SabiKick</h3>
            {SABIKICK.map((item) => (
              <div className="vs-row" key={item}>
                <span className="mark" aria-hidden="true">
                  ✓
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
