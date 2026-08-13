import Link from 'next/link';

export const metadata = {
  title: 'FAQ — SabiKick',
  description:
    'Answers to common questions about SabiKick: is it gambling, can I play free, how prizes work, wallets, chips, budget boosts and more.',
};

export default function FaqPage() {
  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-8">
          <h1 className="display text-4xl text-volt">Frequently asked questions</h1>
          <p className="mt-2 text-muted">
            Quick answers about how SabiKick works — and why it&apos;s a game of skill, not gambling.
            Want the full story?{' '}
            <Link href="/about" className="text-volt underline underline-offset-4">Read About →</Link>
          </p>
        </header>

        <div className="flex flex-col gap-2.5">
          <Faq q="Is SabiKick gambling?">
            No. Gambling means wagering on an uncertain outcome against a house that profits when you
            lose. On SabiKick there are <b className="text-ice">no odds and no bookmaker</b> — you
            compete against other fans on football knowledge and squad management, the same skills as
            any fantasy league. In paid pools, the prize is funded by the players who enter; the
            platform never bets against you.
          </Faq>
          <Faq q="Can I play — and win — for free?">
            Yes. Every mode has a <b className="text-ice">free way to play</b>, and free players can
            reach every ceiling. <b className="text-ice">Sponsored pools</b> even add real USDC prizes
            with no entry fee, so you can win money without ever paying in.
          </Faq>
          <Faq q="What decides who wins prizes?">
            <b className="text-ice">Fantasy skill only.</b> The competitive monthly and season
            leaderboards rank you purely on how your squad performs on real match stats. Quiz points
            and streaks don&apos;t buy you rank — they earn you <b className="text-ice">tools</b>{' '}
            (budget, chips) that help you build a better squad.
          </Faq>
          <Faq q="Doesn’t paying for budget boosts make it pay-to-win?">
            No — budget boosts are <b className="text-ice">hard-capped at +15%</b>, and that exact cap
            is reachable <b className="text-ice">for free</b> by keeping a daily streak. Paying only
            gets you there faster; a committed free player ends up with the same budget. Money can
            never buy a permanent edge.
          </Faq>
          <Faq q="What’s the difference between the Quiz and the Streak?">
            The <b className="text-ice">Quiz</b> is a daily 5-question game that earns points and
            sharpens your tools. Your <b className="text-ice">Streak</b> is simply showing up each day
            — you can mark it on the Streak page <b className="text-ice">without doing the quiz</b> if
            you&apos;re short on time. Keeping a streak unlocks budget boosts and a free Triple Captain.
          </Faq>
          <Faq q="How do prizes get paid out?">
            Automatically, by <b className="text-ice">smart contract</b> on the Stellar network. Pool
            rules — entry fee, the transparent platform fee (capped at 10%), and the prize split — are
            public and enforced on-chain. Winnings land straight in your wallet; there&apos;s no
            company approval step to trust.
          </Faq>
          <Faq q="Can I stake money on a 1v1 match?">
            Yes. In <b className="text-ice">Compete</b>, you can challenge a rival head-to-head and
            both sides stake the same USDC amount — the winner takes the pot. It&apos;s optional; you
            can also battle a rival for free. Stakes are held and paid out by{' '}
            <b className="text-ice">smart contract</b>, just like every other prize pool.
          </Faq>
          <Faq q="What wallet do I need?">
            Any Stellar wallet works, and you keep full custody of your funds — SabiKick never
            holds your money. The app runs on <b className="text-ice">Stellar Testnet</b>.
          </Faq>
          <Faq q="Which players and leagues can I pick?">
            A combined <b className="text-ice">Premier League + LaLiga</b> pool — so Salah and Mbappé
            can line up in the same squad. Two formats: <b className="text-ice">5-Aside</b> (8 players)
            and <b className="text-ice">Classic</b> (15).
          </Faq>
          <Faq q="What are chips?">
            One-shot boosts you play on a single gameweek. <b className="text-ice">Triple Captain</b>{' '}
            makes your captain score 3× (you can hold up to 2 a season — one free from a 30-day streak,
            one bought), and <b className="text-ice">Bench Boost</b> counts your whole bench.
          </Faq>
          <Faq q="Is there a SabiKick token to buy?">
            No. There&apos;s <b className="text-ice">no app token and nothing to speculate on</b>.
            Prizes and purchases use USDC, a stablecoin. We keep it simple and skill-based on purpose.
          </Faq>
        </div>

        <p className="mt-10 text-center text-sm text-muted">
          Still stuck? <Link href="/rules" className="text-volt underline underline-offset-4">Read the full rules →</Link>
        </p>
      </div>
    </main>
  );
}

/** No-JS accordion item (native <details>) — the page stays server-rendered. */
function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-line bg-navy2 p-4 open:border-volt/40">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-ice [&::-webkit-details-marker]:hidden">
        <span>{q}</span>
        <span className="shrink-0 text-volt transition-transform group-open:rotate-45" aria-hidden="true">+</span>
      </summary>
      <p className="mt-3 text-sm text-muted">{children}</p>
    </details>
  );
}
