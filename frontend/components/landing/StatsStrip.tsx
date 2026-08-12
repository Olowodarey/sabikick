type Stat = {
  big: string;
  title: string;
  body: string;
};

const STATS: readonly Stat[] = [
  {
    big: "<$0.01",
    title: "Transaction cost",
    body: "Built on Stellar — playing costs less than one cent in fees, paid in stablecoins.",
  },
  {
    big: "5s",
    title: "Settlement time",
    body: "Stellar confirms transactions in seconds, so payouts land in your wallet almost instantly.",
  },
  {
    big: "100%",
    title: "Transparent",
    body: "Prizes, payouts and streaks live on-chain. The rules are code — nobody can bend them.",
  },
];

export function StatsStrip() {
  return (
    <div className="chain">
      <div className="wrap chain-in">
        {STATS.map((stat) => (
          <div className="chain-item" key={stat.title}>
            <span className="big">{stat.big}</span>
            <h4>{stat.title}</h4>
            <p>{stat.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
