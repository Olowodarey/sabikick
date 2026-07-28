type Game = {
  eyebrow: string;
  title: string;
  body: string;
  chip: string;
};

const GAMES: readonly Game[] = [
  {
    eyebrow: "EVERY DAY",
    title: "Daily quiz",
    body: "5 questions drop at 7pm. Answer fast, keep your streak alive, and watch your multiplier grow — day 30 pays double points on everything.",
    chip: "Free forever",
  },
  {
    eyebrow: "ALL WEEK",
    title: "7-pick fantasy",
    body: "5 starters, 2 subs, one captain, one budget. Auto-subs rescue you if your player doesn't feature. Build your team in the time of one bus ride — free to play, win real cUSD from sponsored prizes.",
    chip: "Free · sponsored prizes",
  },
  {
    eyebrow: "DON'T BREAK IT",
    title: "Daily streak",
    body: "Show up every day and your streak grows — it feeds your rating and unlocks rewards at 7, 14 and 30 days. Miss a day? Pay a small fee or spend a shield to save it.",
    chip: "Your consistency, on-chain",
  },
];

export function Games() {
  return (
    <section id="games" className="section">
      <div className="wrap">
        <p className="sec-kicker">Three ways to play, one leaderboard</p>
        <h2 className="sec-title display">Every day get reason to show up</h2>
        <p className="sec-sub">
          Quiz, fantasy and streaks all feed one season leaderboard and build
          your permanent Football IQ rating. Quiz keeps you sharp daily, streaks
          reward showing up, and fantasy runs all week — every one of them free
          to play.
        </p>
        <div className="games">
          {GAMES.map((game) => (
            <article className="game" key={game.title}>
              <span className="num">{game.eyebrow}</span>
              <h3>{game.title}</h3>
              <p>{game.body}</p>
              <span className="chip">{game.chip}</span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
