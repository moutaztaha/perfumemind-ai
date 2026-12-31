-- CreateTable
CREATE TABLE "AiSettings" (
    "id" TEXT NOT NULL,
    "provider" VARCHAR(100) NOT NULL,
    "apiKeyEnc" VARCHAR(512) NOT NULL,
    "baseUrl" VARCHAR(2048) NOT NULL,
    "chatModel" VARCHAR(200) NOT NULL,
    "embeddingModel" VARCHAR(200),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastTestAt" TIMESTAMP(3),
    "lastTestStatus" VARCHAR(50),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiSettings_pkey" PRIMARY KEY ("id")
);
