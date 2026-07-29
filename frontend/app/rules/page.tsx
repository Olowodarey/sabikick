import Link from 'next/link';

export const metadata = {
  title: 'How SabiKick Works — Rules',
  description: 'Games, streaks, budget, transfers, scoring and prizes.',
};

export default function RulesPage() {
  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-8">
          <h1 className="display text-4xl text-volt">How it works</h1>
          <p className="mt-2 text-muted">
            SabiKick is a <b className="text-ice">skill</b> game — you compete on football
            knowledge and management against other fans, never against a bookie. There&apos;s
            always a free way to play, and money never buys a bigger ceiling than a loyal
            free player reaches.
          </p>
          <p className="mt-3 text-sm text-muted">
            Just have a quick question?{' '}
            <Link href="/faq" className="text-volt underline underline-offset-4">
              See the FAQ →
            </Link>
          </p>
        </header>

        <Section title="Daily Quiz">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li>5 football questions drop every day. Answer fast — there&apos;s a speed bonus.</li>
            <li>Playing every day builds your <b>streak</b>, which multiplies your points (day 3 = 1.2×, day 7 = 1.5×, day 30 = 2×).</li>
            <li>The quiz is <b>free forever</b>.</li>
          </ul>
        </Section>

        <Section title="Streaks & rewards (why you log in daily)">
          <p className="mb-2 text-muted">Showing up every day can&apos;t be faked, so it earns real perks:</p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li><b>7-day streak</b> — a badge.</li>
            <li><b>14-day streak</b> — a streak <b>shield</b> (softens one missed day) and your first <b>budget boost</b>.</li>
            <li><b>30-day streak</b> — <b>2 free emergency-transfer vouchers</b> + more budget.</li>
            <li><b>60-day streak</b> — your budget reaches the maximum boost.</li>
          </ul>
          <p className="mt-2 text-sm text-muted">Miss a day and your streak resets, but you can pay a small fee to recover a recent lapse (up to 10 days).</p>
        </Section>

        <Section title="Fantasy — two formats, one player pool">
          <p className="mb-2 text-muted">Pick real players from a mixed <b>English Premier League + LaLiga</b> pool — Salah and Mbappé can line up together.</p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li><b>5-Aside</b> — an 8-player squad: 5 starters + 3 subs. The fast, casual format.</li>
            <li><b>Classic</b> — a 15-player squad: 11 starters + 4 subs. The full manager experience.</li>
            <li>Both are <b>always free to enter</b>. Pick a <b>captain</b> (scores double) and a <b>vice</b> (takes over if your captain doesn&apos;t play). Subs auto-come-in only for starters who played 0 minutes.</li>
          </ul>
        </Section>

        <Section title="Budget — build the best squad you can">
          <p className="mb-2 text-muted">
            You get a fixed pot of <b>budget credits</b> to buy your squad (5-Aside starts at 60, Classic at 100 — these are game credits, <b>not</b> dollars). Star players cost more, so you can&apos;t just buy everyone — that&apos;s the skill.
          </p>
          <p className="mb-2 text-muted">You can <b>grow your budget by up to +15%</b>, in two ways that share the <b>same cap</b>:</p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li><b>Free — keep a daily streak.</b> Budget unlocks at 14, 30 and 60 days. Log in every day and you reach the full boost without paying a cent.</li>
            <li><b>Top up with cUSD.</b> In a hurry? Buy budget with cUSD, up to the very same +15% cap.</li>
          </ul>
          <p className="mt-2 text-sm text-muted">Because both paths cap at +15%, paying only gets you there faster — a committed free player ends up with exactly the same budget. Nobody can buy an unlimited edge.</p>
        </Section>

        <Section title="Transfers">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li><b>Transfer window:</b> open 2 fixed days each week to change your squad freely.</li>
            <li><b>Weekend emergency transfers:</b> if a player is injured, suspended or dropped after the window closes, you can rescue your squad — <b>5-Aside: up to 1</b> emergency transfer, <b>Classic: up to 2</b> per gameweek.</li>
            <li>Pay for an emergency transfer with <b>cUSD</b>, or spend a <b>free voucher</b> earned from your streak.</li>
            <li>Emergency transfers are <b>rescue-only</b> — they can only replace a flagged (injured/suspended/benched) player, never react to confirmed line-ups. That keeps it fair, not pay-to-win.</li>
          </ul>
        </Section>

        <Section title="Scoring & the leaderboard">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li>Players earn points from real match stats — goals, assists, clean sheets, minutes, cards.</li>
            <li>Each gameweek your squad gets a <b>0–100 grade</b> versus everyone else in your format, so a great 5-Aside week and a great Classic week are worth the same.</li>
            <li>Your season <b>General ranking</b> = <b>50% Fantasy + 30% Streak + 20% Quiz</b>.</li>
            <li><b>Free and paid entries are graded identically</b> — only your best grade counts, and paying never adds season points.</li>
          </ul>
        </Section>

        <Section title="Tournaments & prizes">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li>Every game has a <b>free-to-play</b> version, always.</li>
            <li>Optional <b>paid tournaments</b> run alongside: pay an entry fee, and winners split the pot. A small transparent platform fee (up to 10%) comes off the top — the rest goes to players. No house betting against you.</li>
            <li>Prizes are <b>top-heavy</b> but the more managers enter, the more people win.</li>
            <li><b>Sponsored pools</b> add prize money with <b>no fee taken</b> — 100% to winners — so free players can win real cUSD too.</li>
            <li>Winnings land in your MiniPay wallet <b>instantly</b>, paid by smart contract.</li>
          </ul>
        </Section>

        <Section title="Fair play">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted marker:text-volt">
            <li>Skill, never betting: no odds, no match-outcome wagers, no house profiting from your losses.</li>
            <li>Paid items are rescue or speed-up only, capped, and always earnable free — they never buy a permanent advantage.</li>
            <li>No app token, no speculation.</li>
          </ul>
        </Section>

        <p className="mt-10 text-center text-sm text-muted">
          Ready? <Link href="/fantasy" className="text-volt underline underline-offset-4">Pick your squad →</Link>
        </p>
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8 rounded-xl border border-line bg-navy2 p-5">
      <h2 className="mb-3 text-lg font-semibold text-volt">{title}</h2>
      {children}
    </section>
  );
}
