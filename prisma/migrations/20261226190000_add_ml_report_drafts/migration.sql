-- Create enum for ML report draft lifecycle
CREATE TYPE "MlReportDraftStatus" AS ENUM (
    'DRAFT',
    'PUBLISHED',
    'EXPIRED'
);

-- Create ML report drafts table
CREATE TABLE "MlReportDraft" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "imageUrl" TEXT,
    "status" "MlReportDraftStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedReportId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MlReportDraft_pkey" PRIMARY KEY ("id")
);

-- Ensure a published report can only be associated once
CREATE UNIQUE INDEX "MlReportDraft_publishedReportId_key"
ON "MlReportDraft"("publishedReportId");

-- Index draft lookups by user and status
CREATE INDEX "MlReportDraft_userId_status_idx"
ON "MlReportDraft"("userId", "status");

-- Index draft expiration checks
CREATE INDEX "MlReportDraft_expiresAt_idx"
ON "MlReportDraft"("expiresAt");

-- Connect drafts to their owning users
ALTER TABLE "MlReportDraft"
ADD CONSTRAINT "MlReportDraft_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "User"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
