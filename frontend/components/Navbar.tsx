'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAccount, useReadContract } from 'wagmi';
import { ConnectButton } from '@/components/ConnectButton';
import { useIsAdmin } from '@/lib/admin';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';

/** Global nav links. Add new app routes here.
 *  - `adminOnly` links only render for the backend-configured admin wallet.
 *  - `slot: 'right'` pins a link to the right group (next to Connect); the rest
 *    live in the centered group. */
const LINKS: {
  href: string;
  label: string;
  adminOnly?: boolean;
  slot?: 'right';
}[] = [
  { href: '/play', label: 'Play' },
  { href: '/fantasy', label: 'Pick Squad' },
  { href: '/store', label: 'Shop' },
  { href: '/tournaments', label: 'Tournaments' },
  { href: '/rivals', label: 'Rivals' },
  { href: '/rooms', label: 'Leagues' },
  { href: '/leaderboard', label: 'Standings' },
  { href: '/about', label: 'About' },
  { href: '/rules', label: 'Rules' },
  { href: '/profile', label: 'Profile', slot: 'right' },
  { href: '/admin', label: 'Admin', adminOnly: true, slot: 'right' },
];

/** Site-wide navigation bar, rendered once in the root layout. Full-bleed:
 *  logo hugs the left edge, links sit centered, profile + Connect hug the right.
 *  Below `lg` the links collapse into a hamburger menu. */
export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const admin = useIsAdmin();

  // Hide admin-only links unless the connected wallet is the admin. The hook
  // returns false during SSR and first hydration, so admin links stay hidden in
  // both renders (no hydration mismatch) and appear once the admin connects.
  const links = LINKS.filter((l) => !l.adminOnly || admin);
  const centerLinks = links.filter((l) => l.slot !== 'right');
  const rightLinks = links.filter((l) => l.slot === 'right');

  // Active when the path matches exactly or is a sub-route (e.g. /fantasy/…).
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav className="nav" aria-label="Primary">
      <div className="grid h-[68px] w-full grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 md:px-8">
        {/* Left edge — logo */}
        <Link href="/" className="logo justify-self-start" aria-label="SabiKick home">
          <span className="logo-ball" aria-hidden="true" />
          <span>
            Sabi<b>Kick</b>
          </span>
        </Link>

        {/* Center — primary nav links */}
        <div className="hidden items-center gap-6 justify-self-center lg:flex">
          {centerLinks.map((l) => (
            <NavLink key={l.href} href={l.href} active={isActive(l.href)}>
              {l.label}
            </NavLink>
          ))}
        </div>

        {/* Right edge — streak pill + profile/admin + Connect (desktop) / streak + Connect + menu (mobile) */}
        <div className="justify-self-end">
          <div className="hidden items-center gap-5 lg:flex">
            <StreakPill active={isActive('/streak')} />
            {rightLinks.map((l) => (
              <NavLink key={l.href} href={l.href} active={isActive(l.href)}>
                {l.label}
              </NavLink>
            ))}
            <ConnectButton />
          </div>

          <div className="flex items-center gap-3 lg:hidden">
            <StreakPill active={isActive('/streak')} />
            <ConnectButton />
            <button
              type="button"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="grid h-10 w-10 place-items-center rounded-md border border-line text-ice"
            >
              <HamburgerIcon open={open} />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile dropdown */}
      {open && (
        <div className="border-t border-line bg-navy lg:hidden">
          <div className="flex flex-col px-4 py-2">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(l.href) ? 'page' : undefined}
                className={`border-b border-line/60 py-3 text-base font-semibold ${
                  isActive(l.href) ? 'text-volt' : 'text-ice'
                }`}
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
}

/** Connected-only 🔥 streak pill sitting by Profile — glanceable current streak,
 *  taps through to the full Streak page. Hidden (renders null) during SSR / when
 *  disconnected, so there's no hydration mismatch. */
function StreakPill({ active }: { active: boolean }) {
  const { address, isConnected } = useAccount();
  const { data: user } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'users',
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });
  if (!isConnected) return null;
  const streak = user ? Number(user[0]) : 0;

  return (
    <Link
      href="/streak"
      aria-label={`Your streak: ${streak} days`}
      aria-current={active ? 'page' : undefined}
      title="Your streak — mark today"
      className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-sm font-bold transition ${
        active ? 'border-volt bg-volt/15 text-volt' : 'border-line text-ice hover:border-volt/50'
      }`}
    >
      <span aria-hidden="true">🔥</span>
      <span className="tabular-nums">{streak}</span>
    </Link>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`relative whitespace-nowrap py-1 text-[15px] font-semibold transition-colors ${
        active
          ? 'text-volt after:absolute after:inset-x-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-volt after:content-[""]'
          : 'text-muted hover:text-ice'
      }`}
    >
      {children}
    </Link>
  );
}

function HamburgerIcon({ open }: { open: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
      {open ? (
        <path
          d="M5 5l10 10M15 5L5 15"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M3 6h14M3 10h14M3 14h14"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
