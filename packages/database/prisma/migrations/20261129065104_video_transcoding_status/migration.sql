-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "video_status" ADD VALUE 'PROCESSING';
ALTER TYPE "video_status" ADD VALUE 'READY';
ALTER TYPE "video_status" ADD VALUE 'FAILED';

-- AlterTable
ALTER TABLE "videos" ADD COLUMN     "failure_reason" TEXT,
ADD COLUMN     "processing_started_at" TIMESTAMP(3),
ADD COLUMN     "transcoded_at" TIMESTAMP(3);
