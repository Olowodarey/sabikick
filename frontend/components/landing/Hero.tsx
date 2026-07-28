import { QuizCard } from "./QuizCard";

export function Hero() {
  return (
    <header className="hero" id="top">
      <div className="wrap hero-in">
        <div>
          <span className="kicker">
            Daily football skill game · Built on Celo
          </span>
          <h1 className="display">
            You sabi ball?
            <br />
            <span className="volt">Prove am.</span>
          </h1>
          <p className="lead">
            Daily quiz. 7-pick fantasy. Daily streaks. Compete against your
            friends — <strong>not against a bookie</strong> — and winners get
            paid instantly in stablecoins. <strong>Always free to play</strong>{" "}
            — no stakes, ever. Prizes are sponsor-funded.
          </p>
          <div className="hero-ctas">
            <a className="btn" href="#waitlist">
              Join the waitlist
            </a>
            <a className="btn btn-ghost" href="#games">
              See how it works
            </a>
          </div>
          <p className="hero-note">
            Launching first inside MiniPay — the wallet 15M+ people already use.
          </p>
        </div>
        <QuizCard />
      </div>
    </header>
  );
}
