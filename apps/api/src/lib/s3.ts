import { S3Client } from "@aws-sdk/client-s3";
import { env } from "@/config/env";

/** The shared S3 client, created once and reused for every request. */
export const s3 = new S3Client({
  region: env.S3_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
});
