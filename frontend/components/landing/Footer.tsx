import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap foot-in">
        <Logo />
        <span>
          Skill-based competition. Play responsibly. 18+ where USDC features apply.
        </span>
        <span>© 2026 SabiKick · Built on Stellar</span>
      </div>
    </footer>
  );
}
