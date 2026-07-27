type Stat = {
  big: string;
  title: string;
  body: string;
};

const STATS: readonly Stat[] = [
  {
    big: "<$0.01",
    title: "Transaction cost",
    body: "Built on Celo — playing costs less than one cent in gas, paid in stablecoins.",
  },
  {
    big: "15M+",
    title: "Wallets ready",
    body: "Launching inside MiniPay, the stablecoin wallet millions already trust across Africa.",
  },
  {
    big: "100%",
    title: "Transparent",
    body: "Pools, payouts, streaks and fees live on-chain. The rules are code — nobody can bend them.",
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
