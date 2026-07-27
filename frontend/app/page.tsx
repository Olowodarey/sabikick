import type { Metadata } from "next";
import { Nav } from "@/components/landing/Nav";
import { Hero } from "@/components/landing/Hero";
import { Ticker } from "@/components/landing/Ticker";
import { Games } from "@/components/landing/Games";
import { FairPlay } from "@/components/landing/FairPlay";
import { Streaks } from "@/components/landing/Streaks";
import { StatsStrip } from "@/components/landing/StatsStrip";
import { Waitlist } from "@/components/landing/Waitlist";
import { Footer } from "@/components/landing/Footer";

export const metadata: Metadata = {
  title: "SabiKick — You sabi ball? Prove am.",
  description:
    "SabiKick is a daily skill-based football competition. Quiz, predictions and 7-pick fantasy. Compete with friends, win real money instantly. Free to play, from $0.10 to compete.",
};

export default function Home() {
  return (
    <>
      <Nav />
      <Hero />
      <Ticker />
      <main>
        <Games />
        <FairPlay />
        <Streaks />
        <StatsStrip />
        <Waitlist />
      </main>
      <Footer />
    </>
  );
}
