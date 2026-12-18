-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "shiftActive" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shiftStartedAt" TIMESTAMP(3);
