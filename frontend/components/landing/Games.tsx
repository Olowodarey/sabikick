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
    eyebrow: "MATCHDAY",
    title: "Predictions",
    body: "Predict 6 matches and rank them by confidence. It's judgement, not luck — the top 15–25% of the leaderboard share the pot, paid the second results land.",
    chip: "Free league + $0.20 pools",
  },
  {
    eyebrow: "ALL WEEK",
    title: "7-pick fantasy",
    body: "5 starters, 2 subs, one captain, one budget. Auto-subs rescue you if your player doesn't feature. Build your team in the time of one bus ride.",
    chip: "Weekly reset, no stress",
  },
];

export function Games() {
  return (
    <section id="games" className="section">
      <div className="wrap">
        <p className="sec-kicker">Three games, one leaderboard</p>
        <h2 className="sec-title display">Every day get reason to show up</h2>
        <p className="sec-sub">
          Everything you play earns Fan Points into one season leaderboard, and
          builds your permanent Football IQ rating. Quiz keeps you sharp daily,
          predictions own the weekend, fantasy fills the days between.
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
