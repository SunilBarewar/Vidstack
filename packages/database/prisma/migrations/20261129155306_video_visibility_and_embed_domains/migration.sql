-- CreateEnum
CREATE TYPE "video_visibility" AS ENUM ('PRIVATE', 'PUBLIC');

-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "embed_domains" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "videos" ADD COLUMN     "visibility" "video_visibility" NOT NULL DEFAULT 'PRIVATE';
