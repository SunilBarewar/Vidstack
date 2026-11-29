-- CreateEnum
CREATE TYPE "rendition_format" AS ENUM ('MP4', 'HLS');

-- CreateTable
CREATE TABLE "video_renditions" (
    "id" TEXT NOT NULL,
    "video_id" TEXT NOT NULL,
    "format" "rendition_format" NOT NULL,
    "height" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "s3_key" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "duration_seconds" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_renditions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "video_renditions_s3_key_key" ON "video_renditions"("s3_key");

-- CreateIndex
CREATE UNIQUE INDEX "video_renditions_video_id_format_height_key" ON "video_renditions"("video_id", "format", "height");

-- AddForeignKey
ALTER TABLE "video_renditions" ADD CONSTRAINT "video_renditions_video_id_fkey" FOREIGN KEY ("video_id") REFERENCES "videos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
