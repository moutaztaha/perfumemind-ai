-- CreateTable
CREATE TABLE "UserPerfumeHistory" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "notes" TEXT,
    "loggedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPerfumeHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UserPerfumeHistory_perfumeId_idx" ON "UserPerfumeHistory"("perfumeId");

-- AddForeignKey
ALTER TABLE "UserPerfumeHistory" ADD CONSTRAINT "UserPerfumeHistory_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;
