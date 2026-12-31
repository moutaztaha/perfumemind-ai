-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MASCULINE', 'FEMININE', 'UNISEX');

-- CreateEnum
CREATE TYPE "Concentration" AS ENUM ('EDT', 'EDP', 'PARFUM', 'COLOGNE', 'OTHER');

-- CreateEnum
CREATE TYPE "PerfumeStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING_REVIEW');

-- CreateEnum
CREATE TYPE "EnrichmentStatus" AS ENUM ('PENDING', 'PARTIAL', 'COMPLETE');

-- CreateEnum
CREATE TYPE "NoteLayer" AS ENUM ('TOP', 'MIDDLE', 'BASE');

-- CreateEnum
CREATE TYPE "CategoryType" AS ENUM ('SCENT_FAMILY', 'STYLE', 'MOOD');

-- CreateEnum
CREATE TYPE "Season" AS ENUM ('SPRING', 'SUMMER', 'FALL', 'WINTER');

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('EN', 'AR');

-- CreateEnum
CREATE TYPE "SourceType" AS ENUM ('WEBSITE', 'BLOG', 'YOUTUBE', 'REDDIT', 'FORUM');

-- CreateEnum
CREATE TYPE "SimilarityMethod" AS ENUM ('NOTES_OVERLAP', 'EMBEDDING_COSINE', 'COMMUNITY_MENTION', 'HYBRID');

-- CreateEnum
CREATE TYPE "AnalysisType" AS ENUM ('EXTRACTION', 'SUMMARY', 'DNA', 'CATEGORIZATION', 'EMBEDDING');

-- CreateEnum
CREATE TYPE "CrawlJobType" AS ENUM ('NEW_PERFUMES', 'REVIEWS', 'PRICES', 'CLONES');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'RETRYING');

-- CreateTable
CREATE TABLE "Perfume" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "brandId" TEXT NOT NULL,
    "perfumeLineId" TEXT,
    "releaseYear" INTEGER,
    "perfumer" VARCHAR(255),
    "gender" "Gender" NOT NULL,
    "concentration" "Concentration" NOT NULL,
    "description" VARCHAR(5000),
    "aiSummary" VARCHAR(2000),
    "personality" VARCHAR(500),
    "longevity" DECIMAL(3,1),
    "projection" DECIMAL(3,1),
    "sillage" DECIMAL(3,1),
    "priceMin" DECIMAL(10,2),
    "priceMax" DECIMAL(10,2),
    "sourceRefs" TEXT[],
    "status" "PerfumeStatus" NOT NULL DEFAULT 'ACTIVE',
    "enrichmentStatus" "EnrichmentStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Perfume_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "country" VARCHAR(100),
    "description" VARCHAR(2000),
    "logoUrl" TEXT,
    "isArabic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeLine" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "brandId" TEXT NOT NULL,
    "description" VARCHAR(1000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerfumeLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Note" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "nameAr" VARCHAR(255),
    "category" VARCHAR(100),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Accord" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "nameAr" VARCHAR(255),
    "color" VARCHAR(7),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Accord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeNote" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "noteId" TEXT NOT NULL,
    "layer" "NoteLayer" NOT NULL,
    "prominence" INTEGER,

    CONSTRAINT "PerfumeNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeAccord" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "accordId" TEXT NOT NULL,
    "strength" DECIMAL(3,2),

    CONSTRAINT "PerfumeAccord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "nameAr" VARCHAR(255),
    "type" "CategoryType" NOT NULL,
    "slug" VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeCategory" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "confidence" DECIMAL(3,2) NOT NULL,

    CONSTRAINT "PerfumeCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeSeason" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "season" "Season" NOT NULL,
    "score" DECIMAL(3,2) NOT NULL,

    CONSTRAINT "PerfumeSeason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeOccasion" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "occasion" VARCHAR(100) NOT NULL,

    CONSTRAINT "PerfumeOccasion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeScentTag" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "tag" VARCHAR(100) NOT NULL,
    "tagAr" VARCHAR(100),

    CONSTRAINT "PerfumeScentTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeDNA" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "freshness" DECIMAL(3,2) NOT NULL,
    "aquatic" DECIMAL(3,2) NOT NULL,
    "citrus" DECIMAL(3,2) NOT NULL,
    "woody" DECIMAL(3,2) NOT NULL,
    "sweetness" DECIMAL(3,2) NOT NULL,
    "masculinity" DECIMAL(3,2) NOT NULL,
    "summer" DECIMAL(3,2) NOT NULL,
    "office" DECIMAL(3,2) NOT NULL,
    "luxuryFeel" DECIMAL(3,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PerfumeDNA_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "language" "Language" NOT NULL DEFAULT 'EN',
    "rating" DECIMAL(3,1),
    "author" VARCHAR(255),
    "sourceUrl" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewSource" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "type" "SourceType" NOT NULL,
    "language" "Language" NOT NULL DEFAULT 'EN',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimilarityRelation" (
    "id" TEXT NOT NULL,
    "fromPerfumeId" TEXT NOT NULL,
    "toPerfumeId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "explanation" VARCHAR(1000),
    "method" "SimilarityMethod" NOT NULL,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimilarityRelation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CloneRelation" (
    "id" TEXT NOT NULL,
    "originalId" TEXT NOT NULL,
    "cloneId" TEXT NOT NULL,
    "confidence" DECIMAL(3,2) NOT NULL,
    "sourceRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CloneRelation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerfumeImage" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "originalPath" TEXT NOT NULL,
    "mediumPath" TEXT NOT NULL,
    "thumbnailPath" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "imageHash" VARCHAR(64) NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerfumeImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceHistory" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "source" VARCHAR(255) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAnalysis" (
    "id" TEXT NOT NULL,
    "perfumeId" TEXT NOT NULL,
    "type" "AnalysisType" NOT NULL,
    "input" JSONB NOT NULL,
    "output" JSONB NOT NULL,
    "confidence" DECIMAL(3,2) NOT NULL,
    "model" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrawlJob" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "type" "CrawlJobType" NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "sourceUrl" TEXT,
    "itemsFound" INTEGER NOT NULL DEFAULT 0,
    "itemsProcessed" INTEGER NOT NULL DEFAULT 0,
    "errors" JSONB,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrawlJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Perfume_brandId_idx" ON "Perfume"("brandId");

-- CreateIndex
CREATE INDEX "Perfume_gender_idx" ON "Perfume"("gender");

-- CreateIndex
CREATE INDEX "Perfume_concentration_idx" ON "Perfume"("concentration");

-- CreateIndex
CREATE INDEX "Perfume_createdAt_idx" ON "Perfume"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Perfume_name_brandId_concentration_key" ON "Perfume"("name", "brandId", "concentration");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_name_key" ON "Brand"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_slug_key" ON "Brand"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeLine_name_brandId_key" ON "PerfumeLine"("name", "brandId");

-- CreateIndex
CREATE UNIQUE INDEX "Note_name_key" ON "Note"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Accord_name_key" ON "Accord"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeNote_perfumeId_noteId_layer_key" ON "PerfumeNote"("perfumeId", "noteId", "layer");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeAccord_perfumeId_accordId_key" ON "PerfumeAccord"("perfumeId", "accordId");

-- CreateIndex
CREATE UNIQUE INDEX "Category_name_key" ON "Category"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeCategory_perfumeId_categoryId_key" ON "PerfumeCategory"("perfumeId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeSeason_perfumeId_season_key" ON "PerfumeSeason"("perfumeId", "season");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeOccasion_perfumeId_occasion_key" ON "PerfumeOccasion"("perfumeId", "occasion");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeScentTag_perfumeId_tag_key" ON "PerfumeScentTag"("perfumeId", "tag");

-- CreateIndex
CREATE UNIQUE INDEX "PerfumeDNA_perfumeId_key" ON "PerfumeDNA"("perfumeId");

-- CreateIndex
CREATE INDEX "Review_perfumeId_idx" ON "Review"("perfumeId");

-- CreateIndex
CREATE INDEX "Review_sourceId_idx" ON "Review"("sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewSource_name_key" ON "ReviewSource"("name");

-- CreateIndex
CREATE UNIQUE INDEX "SimilarityRelation_fromPerfumeId_toPerfumeId_key" ON "SimilarityRelation"("fromPerfumeId", "toPerfumeId");

-- CreateIndex
CREATE INDEX "SimilarityRelation_score_idx" ON "SimilarityRelation"("score");

-- CreateIndex
CREATE UNIQUE INDEX "CloneRelation_originalId_cloneId_key" ON "CloneRelation"("originalId", "cloneId");

-- CreateIndex
CREATE INDEX "PerfumeImage_perfumeId_idx" ON "PerfumeImage"("perfumeId");

-- CreateIndex
CREATE INDEX "PerfumeImage_imageHash_idx" ON "PerfumeImage"("imageHash");

-- CreateIndex
CREATE INDEX "PriceHistory_perfumeId_recordedAt_idx" ON "PriceHistory"("perfumeId", "recordedAt");

-- CreateIndex
CREATE INDEX "AIAnalysis_perfumeId_type_idx" ON "AIAnalysis"("perfumeId", "type");

-- CreateIndex
CREATE INDEX "CrawlJob_status_idx" ON "CrawlJob"("status");

-- CreateIndex
CREATE INDEX "CrawlJob_createdAt_idx" ON "CrawlJob"("createdAt");

-- AddForeignKey
ALTER TABLE "Perfume" ADD CONSTRAINT "Perfume_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Perfume" ADD CONSTRAINT "Perfume_perfumeLineId_fkey" FOREIGN KEY ("perfumeLineId") REFERENCES "PerfumeLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeLine" ADD CONSTRAINT "PerfumeLine_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeNote" ADD CONSTRAINT "PerfumeNote_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeNote" ADD CONSTRAINT "PerfumeNote_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "Note"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeAccord" ADD CONSTRAINT "PerfumeAccord_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeAccord" ADD CONSTRAINT "PerfumeAccord_accordId_fkey" FOREIGN KEY ("accordId") REFERENCES "Accord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeCategory" ADD CONSTRAINT "PerfumeCategory_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeCategory" ADD CONSTRAINT "PerfumeCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeSeason" ADD CONSTRAINT "PerfumeSeason_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeOccasion" ADD CONSTRAINT "PerfumeOccasion_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeScentTag" ADD CONSTRAINT "PerfumeScentTag_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeDNA" ADD CONSTRAINT "PerfumeDNA_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "ReviewSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimilarityRelation" ADD CONSTRAINT "SimilarityRelation_fromPerfumeId_fkey" FOREIGN KEY ("fromPerfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimilarityRelation" ADD CONSTRAINT "SimilarityRelation_toPerfumeId_fkey" FOREIGN KEY ("toPerfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CloneRelation" ADD CONSTRAINT "CloneRelation_originalId_fkey" FOREIGN KEY ("originalId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CloneRelation" ADD CONSTRAINT "CloneRelation_cloneId_fkey" FOREIGN KEY ("cloneId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerfumeImage" ADD CONSTRAINT "PerfumeImage_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAnalysis" ADD CONSTRAINT "AIAnalysis_perfumeId_fkey" FOREIGN KEY ("perfumeId") REFERENCES "Perfume"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrawlJob" ADD CONSTRAINT "CrawlJob_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "ReviewSource"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
