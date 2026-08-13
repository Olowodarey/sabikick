import Link from 'next/link';

export const metadata = {
  title: 'About SabiKick — a skill game, not gambling',
  description:
    'SabiKick is a free-to-play, skill-based football fantasy game on Stellar. Compete on football knowledge and squad management — never against a bookie. No odds, no house, no loot boxes.',
};

export default function AboutPage() {
  return (
    <main className="min-h-screen bg-navy text-ice">
      {/* Hero */}
      <section className="border-b border-line px-5 py-14 md:py-20">
        <div className="mx-auto w-full max-w-3xl text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-volt">About SabiKick</p>
          <h1 className="display text-4xl leading-tight text-ice md:text-6xl">
            Football, played on <span className="text-volt">skill</span> — never a bet.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-muted md:text-lg">
            SabiKick is a free-to-play fantasy football game where you compete on your football
            knowledge and squad management against other fans. You always play against people, on
            skill — <b className="text-ice">never against a bookie, and never with odds</b>.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/fantasy" className="btn">Pick your squad</Link>
            <Link href="/rules" className="rounded-md border border-line px-5 py-3 font-semibold text-ice transition hover:border-volt/50">Read the rules</Link>
            <Link href="/faq" className="rounded-md border border-line px-5 py-3 font-semibold text-ice transition hover:border-volt/50">FAQ</Link>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-3xl px-5 py-12 md:py-16">
        {/* What we do */}
        <Section title="What SabiKick is">
          <p className="text-muted">
            SabiKick blends a <b className="text-ice">daily football quiz</b>, a{' '}
            <b className="text-ice">fantasy squad game</b> across two formats, and{' '}
            <b className="text-ice">head-to-head battles</b> — all settled transparently on the
            Stellar network. There is <b className="text-ice">always a free way to play</b>, and
            money can never buy a bigger advantage than a loyal free player reaches.
          </p>
          <p className="mt-3 text-muted">
            The loop is simple: <b className="text-ice">play daily → earn tools → win with those
            tools → climb the leaderboard → win real USDC.</b>
          </p>
        </Section>

        {/* NOT GAMBLING — the headline value */}
        <section className="mb-10 rounded-2xl border-2 border-volt/50 bg-volt/10 p-6 md:p-8">
          <div className="mb-4 flex items-center gap-3">
            <span className="text-2xl">🛡️</span>
            <h2 className="display text-2xl text-volt md:text-3xl">This is a game of skill — not gambling</h2>
          </div>
          <p className="mb-5 text-muted">
            Gambling means wagering on an uncertain outcome against a house that profits from your
            loss. SabiKick is the opposite of that in every way:
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Claim ok>No odds, no bookmaker, no match-outcome bets. You never wager on a result.</Claim>
            <Claim ok>No house edge. When you enter a paid pool, other players fund the prize — the platform never bets against you.</Claim>
            <Claim ok>No loot boxes. Every purchase is deterministic — you always know exactly what you get before you pay.</Claim>
            <Claim ok>Always free to play. Every game mode has a free entry; paid is optional.</Claim>
            <Claim ok>Skill decides prizes. The competitive leaderboard ranks pure fantasy squad performance, not luck.</Claim>
            <Claim ok>Money can’t buy a permanent edge. Budget boosts are hard-capped at +15%, and that cap is reachable for free.</Claim>
          </div>
          <p className="mt-5 text-sm text-muted">
            In short: <b className="text-ice">you compete against other fans on football knowledge
            and management</b> — the same skills as any fantasy league — with prizes funded by
            players and paid out automatically by smart contract.
          </p>
        </section>

        {/* How it works */}
        <Section title="How it works">
          <ol className="space-y-4">
            <Step n={1} title="Play daily (the training ground)">
              Answer a free 5-question football quiz and keep your daily <b className="text-ice">streak</b> alive.
              This earns you <b className="text-ice">tools</b> — squad budget, chips, and Season Pass progress. It’s how you get stronger, not how you’re ranked.
            </Step>
            <Step n={2} title="Build a fantasy squad">
              Pick real players from a combined <b className="text-ice">Premier League + LaLiga</b> pool within a fixed budget — the skill is fitting stars and value together. Two formats: <b className="text-ice">5-Aside</b> (8) and <b className="text-ice">Classic</b> (15).
            </Step>
            <Step n={3} title="Win with your tools">
              Play one-shot <b className="text-ice">chips</b> (Triple Captain, Bench Boost), captain your best pick, and pick the right week to strike.
            </Step>
            <Step n={4} title="Climb & win USDC">
              Your squad is scored on real match stats. Top the <b className="text-ice">monthly and season leaderboards</b> — ranked on fantasy skill only — to win from USDC prize pools paid out on-chain.
            </Step>
          </ol>
          <p className="mt-4 text-sm text-muted">
            Want the fine print — scoring, transfers, deadlines?{' '}
            <Link href="/rules" className="text-volt underline underline-offset-4">Read the full rules →</Link>
          </p>
        </Section>

        {/* What you can play */}
        <Section title="What you can play">
          <div className="grid gap-3 sm:grid-cols-2">
            <Feature icon="🧠" title="Daily Quiz" href="/play">5 questions a day. Free forever. Builds your streak and earns tools.</Feature>
            <Feature icon="🔥" title="Streaks" href="/streak">Show up daily to unlock budget boosts, shields and a free Triple Captain.</Feature>
            <Feature icon="⚽" title="Fantasy" href="/fantasy">Two formats, one cross-league pool. Auto-pick or build it yourself.</Feature>
            <Feature icon="🃏" title="Chips" href="/store">One-shot boosts like Triple Captain (up to 2 a season) and Bench Boost.</Feature>
            <Feature icon="⚔️" title="Compete" href="/compete">Battle a rival 1v1 — play free, or stake USDC and winner takes the pot. Or run a private league with your friends.</Feature>
            <Feature icon="🎟️" title="Tournaments" href="/tournaments">Optional paid pools where players split the pot — funded by players.</Feature>
            <Feature icon="🏆" title="Leaderboards" href="/leaderboard">Monthly &amp; season boards ranked on fantasy skill, with USDC prizes.</Feature>
            <Feature icon="🎫" title="Season Pass" href="/season">Climb tiers by playing — everyone who shows up earns rewards.</Feature>
          </div>
        </Section>

        {/* On-chain trust */}
        <Section title="Transparent by design — built on Stellar">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li>Prizes are held and paid out by <b className="text-ice">smart contracts</b> — not a company wallet you have to trust.</li>
            <li>You keep custody of your funds in <b className="text-ice">your own Stellar wallet</b>; winnings arrive automatically.</li>
            <li>The rules of every pool — entry fee, the small transparent platform fee (capped at 10%), and the prize split — are public and enforced on-chain.</li>
            <li><b className="text-ice">Sponsored pools</b> add prize money with no fee taken — 100% to winners — so free players can win real USDC too.</li>
            <li><b className="text-ice">1v1 stakes</b> are optional — challenge a rival in Compete, both sides stake the same USDC amount, and the winner takes the pot.</li>
          </ul>
        </Section>

        {/* Principles */}
        <Section title="Our fair-play principles">
          <div className="grid gap-3 sm:grid-cols-3">
            <Principle title="Skill over luck">Prizes reward football knowledge and management, never a coin-flip.</Principle>
            <Principle title="Free always wins too">Every mode is free to enter, and free players can reach every ceiling.</Principle>
            <Principle title="No dark patterns">No loot boxes, no fake countdowns, no app token to speculate on.</Principle>
          </div>
        </Section>

        {/* CTA */}
        <div className="mt-12 rounded-2xl border border-line bg-navy2 p-8 text-center">
          <h2 className="display text-2xl text-volt">Ready to play?</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Start free — play today’s quiz, build a squad, and see where you rank. No deposit needed.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/play" className="btn">Play the daily quiz</Link>
            <Link href="/fantasy" className="rounded-md border border-line px-5 py-3 font-semibold text-ice transition hover:border-volt/50">Build a squad</Link>
          </div>
        </div>
      </div>
    </main>
  );
}

/* ---- presentational helpers ---------------------------------------- */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 display text-2xl text-ice">{title}</h2>
      {children}
    </section>
  );
}

function Claim({ children, ok }: { children: React.ReactNode; ok?: boolean }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-line bg-navy2 p-3 text-sm">
      <span className="mt-0.5 text-volt">{ok ? '✓' : '•'}</span>
      <span className="text-muted">{children}</span>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-volt/15 text-sm font-bold text-volt">{n}</span>
      <div>
        <p className="font-semibold text-ice">{title}</p>
        <p className="mt-0.5 text-sm text-muted">{children}</p>
      </div>
    </li>
  );
}

function Feature({ icon, title, href, children }: { icon: string; title: string; href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="rounded-xl border border-line bg-navy2 p-4 transition hover:border-volt/50">
      <p className="font-semibold text-ice">{icon} {title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </Link>
  );
}

function Principle({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-navy2 p-4">
      <p className="font-semibold text-volt">{title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  );
}

