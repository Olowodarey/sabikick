import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap foot-in">
        <Logo />
        <span>
          Skill-based competition. Play responsibly. 18+ where cUSD features apply.
        </span>
        <span>© 2026 SabiKick · Built on Celo</span>
      </div>
    </footer>
  );
}
