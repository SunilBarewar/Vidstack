-- CreateEnum
CREATE TYPE "video_status" AS ENUM ('UPLOADING', 'UPLOADED', 'ABORTED');

-- CreateTable
CREATE TABLE "videos" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "s3_key" TEXT NOT NULL,
    "upload_id" TEXT NOT NULL,
    "status" "video_status" NOT NULL DEFAULT 'UPLOADING',
    "uploaded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "videos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "videos_s3_key_key" ON "videos"("s3_key");

-- CreateIndex
CREATE UNIQUE INDEX "videos_upload_id_key" ON "videos"("upload_id");

-- CreateIndex
CREATE INDEX "videos_account_id_created_at_idx" ON "videos"("account_id", "created_at");

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "videos_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
