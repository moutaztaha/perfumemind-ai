-- CreateTable
CREATE TABLE "CrawlerSettings" (
    "id" TEXT NOT NULL,
    "autoCrawl" BOOLEAN NOT NULL DEFAULT false,
    "intervalMinutes" INTEGER NOT NULL DEFAULT 60,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrawlerSettings_pkey" PRIMARY KEY ("id")
);
