/**
 * Off-chain quiz bank. Correct answers (`answerIndex`) live ONLY on the server
 * and are never sent to the client until after a submission is graded.
 *
 * Per SabiKick scope: quiz answers/scoring are OFF-CHAIN. The contract only
 * records that a user showed up (the on-chain streak stamp).
 */
export interface QuizQuestion {
  id: string;
  question: string;
  options: string[]; // exactly 4
  answerIndex: number; // 0-3 — server-only, never serialized to the client
}

export const QUIZ_BANK: QuizQuestion[] = [
  {
    id: 'q-wc2022-winner',
    question: 'Which country won the 2022 FIFA World Cup?',
    options: ['France', 'Argentina', 'Brazil', 'Croatia'],
    answerIndex: 1,
  },
  {
    id: 'q-ucl-most-titles',
    question: 'Which club has won the most UEFA Champions League titles?',
    options: ['AC Milan', 'Bayern Munich', 'Real Madrid', 'Liverpool'],
    answerIndex: 2,
  },
  {
    id: 'q-messi-ballon',
    question: 'As of 2023, how many Ballon d’Or awards has Lionel Messi won?',
    options: ['6', '7', '8', '5'],
    answerIndex: 2,
  },
  {
    id: 'q-afcon-most',
    question: 'Which nation has won the most Africa Cup of Nations titles?',
    options: ['Nigeria', 'Cameroon', 'Ghana', 'Egypt'],
    answerIndex: 3,
  },
  {
    id: 'q-epl-first-season',
    question: 'In which year did the English Premier League begin?',
    options: ['1992', '1988', '1996', '1990'],
    answerIndex: 0,
  },
  {
    id: 'q-golden-boot-wc22',
    question: 'Who won the Golden Boot at the 2022 World Cup?',
    options: ['Lionel Messi', 'Olivier Giroud', 'Kylian Mbappé', 'Julián Álvarez'],
    answerIndex: 2,
  },
  {
    id: 'q-nigeria-nickname',
    question: 'What is the nickname of the Nigeria national football team?',
    options: ['Black Stars', 'Super Eagles', 'Elephants', 'Indomitable Lions'],
    answerIndex: 1,
  },
  {
    id: 'q-ronaldo-clubs',
    question: 'Which club did Cristiano Ronaldo NOT play for?',
    options: ['Manchester United', 'Juventus', 'Real Madrid', 'Chelsea'],
    answerIndex: 3,
  },
  {
    id: 'q-most-wc-titles',
    question: 'Which country has won the most FIFA World Cups?',
    options: ['Germany', 'Italy', 'Brazil', 'Argentina'],
    answerIndex: 2,
  },
  {
    id: 'q-players-on-pitch',
    question: 'How many players from one team are on the pitch at kickoff?',
    options: ['10', '11', '12', '9'],
    answerIndex: 1,
  },
  {
    id: 'q-haaland-club-2023',
    question: 'Which club did Erling Haaland join in 2022?',
    options: ['Manchester City', 'Real Madrid', 'Chelsea', 'Bayern Munich'],
    answerIndex: 0,
  },
  {
    id: 'q-offside-rule',
    question: 'A player is offside if they are nearer the opponent goal line than…',
    options: [
      'the ball and the last defender',
      'only the ball',
      'the halfway line',
      'the penalty spot',
    ],
    answerIndex: 0,
  },
  {
    id: 'q-drogba-country',
    question: 'Didier Drogba represented which national team?',
    options: ['Ghana', 'Senegal', 'Ivory Coast', 'Nigeria'],
    answerIndex: 2,
  },
  {
    id: 'q-salah-club',
    question: 'Which club does Mohamed Salah play for (as of 2023)?',
    options: ['Chelsea', 'Liverpool', 'Roma', 'Arsenal'],
    answerIndex: 1,
  },
  {
    id: 'q-penalty-distance',
    question: 'From how far out is a penalty kick taken?',
    options: ['10 yards', '12 yards', '11 metres', '18 yards'],
    answerIndex: 2,
  },
];
