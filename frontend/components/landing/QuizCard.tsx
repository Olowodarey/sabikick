"use client";

import { useState } from "react";

type Option = {
  label: string;
  correct: boolean;
};

const OPTIONS: readonly Option[] = [
  { label: "Enyimba", correct: false },
  { label: "Al Ahly", correct: true },
  { label: "TP Mazembe", correct: false },
  { label: "Espérance", correct: false },
];

export function QuizCard() {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const isCorrect = answered && OPTIONS[picked].correct;

  function optionClass(index: number): string {
    if (!answered) return "opt";
    if (OPTIONS[index].correct) return "opt correct";
    if (index === picked) return "opt wrong";
    return "opt";
  }

  return (
    <div className="quiz" id="quizCard">
      <div className="quiz-top">
        <span className="quiz-tag">Today&apos;s quiz · Q1 of 5</span>
        <span className="quiz-streak">🔥 Streak day 12</span>
      </div>
      <h2>Which club has won the most CAF Champions League titles?</h2>
      <div className="quiz-opts">
        {OPTIONS.map((option, index) => (
          <button
            key={option.label}
            type="button"
            className={optionClass(index)}
            disabled={answered}
            aria-pressed={index === picked}
            onClick={() => setPicked(index)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {answered ? (
        <div className="quiz-result" role="status">
          {isCorrect ? (
            <>
              <strong>Correct! +150 pts.</strong> You sabi ball small. Imagine
              doing this daily with a streak multiplier —{" "}
              <a href="#waitlist">join the waitlist</a> and prove it for real.
            </>
          ) : (
            <>
              <strong>Ah! It&apos;s Al Ahly</strong> — record champions of
              Africa. No wahala, the daily quiz will sharpen you.{" "}
              <a href="#waitlist">Join the waitlist</a> and start your streak.
            </>
          )}
        </div>
      ) : null}
      <div className="quiz-foot">
        <span>Speed bonus active</span>
        <span>+50 pts</span>
      </div>
    </div>
  );
}
