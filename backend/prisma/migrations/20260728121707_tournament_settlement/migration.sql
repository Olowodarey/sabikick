-- CreateTable
CREATE TABLE "TournamentDistribution" (
    "poolId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "merkleRoot" TEXT NOT NULL,
    "prizePool" TEXT NOT NULL,
    "entrantCount" INTEGER NOT NULL,
    "winnerCount" INTEGER NOT NULL,
    "finalizedTx" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "TournamentClaim" (
    "poolId" INTEGER NOT NULL,
    "index" INTEGER NOT NULL,
    "address" TEXT NOT NULL,
    "amount" TEXT NOT NULL,
    "proof" TEXT NOT NULL,

    PRIMARY KEY ("poolId", "index"),
    CONSTRAINT "TournamentClaim_poolId_fkey" FOREIGN KEY ("poolId") REFERENCES "TournamentDistribution" ("poolId") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "TournamentClaim_poolId_address_idx" ON "TournamentClaim"("poolId", "address");
