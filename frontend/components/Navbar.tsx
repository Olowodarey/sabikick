'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ConnectButton } from '@/components/ConnectButton';
import { useIsAdmin } from '@/lib/admin';

/** Global nav links. Add new app routes here. `adminOnly` links only render for
 *  the backend-configured admin wallet (ADMIN_ADDRESS, via GET /config). */
const LINKS: { href: string; label: string; adminOnly?: boolean }[] = [
  { href: '/play', label: 'Play' },
  { href: '/fantasy', label: 'Pick Squad' },
  { href: '/store', label: 'Shop' },
  { href: '/season', label: 'Season' },
  { href: '/tournaments', label: 'Tournaments' },
  { href: '/rivals', label: 'Rivals' },
  { href: '/rooms', label: 'Leagues' },
  { href: '/leaderboard', label: 'Leaderboard' },
  { href: '/rules', label: 'Rules' },
  { href: '/profile', label: 'Profile' },
  { href: '/admin', label: 'Admin', adminOnly: true },
];

/** Site-wide navigation bar, rendered once in the root layout. Mobile-friendly:
 *  links collapse into a hamburger menu below the `md` breakpoint. */
export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const admin = useIsAdmin();

  // Hide admin-only links unless the connected wallet is the admin. The hook
  // returns false during SSR and first hydration, so admin links stay hidden in
  // both renders (no hydration mismatch) and appear once the admin connects.
  const links = LINKS.filter((l) => !l.adminOnly || admin);

  return (
    <nav className="nav" aria-label="Primary">
      <div className="wrap nav-in">
        <Link href="/" className="logo" aria-label="SabiKick home">
          <span className="logo-ball" aria-hidden="true" />
          <span>
            Sabi<b>Kick</b>
          </span>
        </Link>

        {/* Desktop links */}
        <div className="hidden items-center gap-7 text-[15px] font-semibold md:flex">
          {links.map((l) => (
            <NavLink key={l.href} href={l.href} active={pathname === l.href}>
              {l.label}
            </NavLink>
          ))}
          <ConnectButton />
        </div>

        {/* Mobile: connect + hamburger */}
        <div className="flex items-center gap-3 md:hidden">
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

      {/* Mobile dropdown */}
      {open && (
        <div className="border-t border-line bg-navy md:hidden">
          <div className="wrap flex flex-col py-2">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={pathname === l.href ? 'page' : undefined}
                className={`border-b border-line/60 py-3 text-base font-semibold ${
                  pathname === l.href ? 'text-volt' : 'text-ice'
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
      className={`transition-colors ${
        active ? 'text-volt' : 'text-muted hover:text-ice'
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
