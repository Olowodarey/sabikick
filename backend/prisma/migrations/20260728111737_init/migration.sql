-- CreateTable
CREATE TABLE "Profile" (
    "address" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT,
    "usernameLower" TEXT,
    "joinedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "QuizSubmission" (
    "address" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "baseScore" INTEGER NOT NULL,
    "speedBonus" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "eligibleForStreak" BOOLEAN NOT NULL,
    "answers" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("address", "day")
);

-- CreateIndex
CREATE UNIQUE INDEX "Profile_usernameLower_key" ON "Profile"("usernameLower");

-- CreateIndex
CREATE INDEX "QuizSubmission_address_idx" ON "QuizSubmission"("address");
