import { Logo } from "./Logo";

export function Nav() {
  return (
    <nav className="nav" aria-label="Primary">
      <div className="wrap nav-in">
        <Logo />
        <div className="nav-links">
          <a href="#games">The games</a>
          <a href="#fair">Why it&apos;s fair</a>
          <a href="#streak">Streaks</a>
          <a className="btn btn-sm" href="#waitlist">
            Join the waitlist
          </a>
        </div>
      </div>
    </nav>
  );
}
