import type { Metadata } from "next";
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
    "SabiKick is a daily skill-based football competition. Daily quiz, 7-pick fantasy and streaks. Compete with friends and win real USDC from sponsor-funded prizes. Always free to play — no stakes, ever.",
};

export default function Home() {
  return (
    <>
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
