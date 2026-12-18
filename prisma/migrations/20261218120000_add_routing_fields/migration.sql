ALTER TABLE "Report" ADD COLUMN "assignedWing" TEXT,
ADD COLUMN "assignedZone" TEXT,
ADD COLUMN "routingConfidence" TEXT;

ALTER TABLE "User" ADD COLUMN "photoUrl" TEXT;
