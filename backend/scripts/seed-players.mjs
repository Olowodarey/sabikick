// Dev seed: a small cross-league (EPL + LaLiga) player pool so the fantasy
// squad-builder has something to pick without a live football feed. Names +
// stats only (no club badges), per the legal-cleanliness rule.
//
// Run: `node scripts/seed-players.mjs` (needs DATABASE_URL in the environment,
// e.g. `node -r dotenv/config scripts/seed-players.mjs dotenv_config_path=.env`).
//
// This talks to Postgres directly via `pg` — no ORM — so it stays a tiny,
// dependency-light utility. The `players` table is created by TypeORM on first
// boot (synchronize), so start the backend once before seeding.
import 'dotenv/config';
import pg from 'pg';

const P = (id, name, position, price, league, team) => ({
  id,
  name,
  position,
  price,
  league,
  team,
});

const players = [
  // GK
  P('gk1', 'A. Becker', 'GK', 6.0, 'EPL', 'Liverpool'),
  P('gk2', 'Ederson', 'GK', 5.5, 'EPL', 'Man City'),
  P('gk3', 'T. Courtois', 'GK', 5.5, 'LALIGA', 'Real Madrid'),
  P('gk4', 'M. ter Stegen', 'GK', 5.0, 'LALIGA', 'Barcelona'),
  // DEF
  P('df1', 'W. Saliba', 'DEF', 6.0, 'EPL', 'Arsenal'),
  P('df2', 'T. Alexander-Arnold', 'DEF', 7.0, 'EPL', 'Liverpool'),
  P('df3', 'R. Dias', 'DEF', 5.5, 'EPL', 'Man City'),
  P('df4', 'A. Robertson', 'DEF', 6.0, 'EPL', 'Liverpool'),
  P('df5', 'A. Rudiger', 'DEF', 5.0, 'LALIGA', 'Real Madrid'),
  P('df6', 'R. Araujo', 'DEF', 5.0, 'LALIGA', 'Barcelona'),
  P('df7', 'D. Carvajal', 'DEF', 5.5, 'LALIGA', 'Real Madrid'),
  P('df8', 'J. Kounde', 'DEF', 5.0, 'LALIGA', 'Barcelona'),
  // MID
  P('mf1', 'M. Salah', 'MID', 13.0, 'EPL', 'Liverpool'),
  P('mf2', 'K. De Bruyne', 'MID', 9.5, 'EPL', 'Man City'),
  P('mf3', 'B. Saka', 'MID', 10.0, 'EPL', 'Arsenal'),
  P('mf4', 'C. Palmer', 'MID', 10.5, 'EPL', 'Chelsea'),
  P('mf5', 'Rodri', 'MID', 6.5, 'EPL', 'Man City'),
  P('mf6', 'Rodrygo', 'MID', 7.0, 'LALIGA', 'Real Madrid'),
  P('mf7', 'Pedri', 'MID', 6.0, 'LALIGA', 'Barcelona'),
  P('mf8', 'J. Bellingham', 'MID', 9.5, 'LALIGA', 'Real Madrid'),
  P('mf9', 'Vinicius Jr', 'MID', 11.0, 'LALIGA', 'Real Madrid'),
  // FWD
  P('fw1', 'E. Haaland', 'FWD', 14.0, 'EPL', 'Man City'),
  P('fw2', 'A. Isak', 'FWD', 8.5, 'EPL', 'Newcastle'),
  P('fw3', 'O. Watkins', 'FWD', 9.0, 'EPL', 'Aston Villa'),
  P('fw4', 'R. Lewandowski', 'FWD', 9.0, 'LALIGA', 'Barcelona'),
  P('fw5', 'A. Griezmann', 'FWD', 8.0, 'LALIGA', 'Atletico'),
  P('fw6', 'L. Yamal', 'FWD', 8.5, 'LALIGA', 'Barcelona'),
];

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

for (const p of players) {
  await client.query(
    `INSERT INTO players (id, name, position, price, league, team, active, "updatedAt")
     VALUES ($1, $2, $3, $4, $5, $6, true, now())
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       position = EXCLUDED.position,
       price = EXCLUDED.price,
       league = EXCLUDED.league,
       team = EXCLUDED.team,
       active = true,
       "updatedAt" = now()`,
    [p.id, p.name, p.position, p.price, p.league, p.team],
  );
}

console.log(`seeded ${players.length} players`);
await client.end();
