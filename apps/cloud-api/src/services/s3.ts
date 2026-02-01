import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  type GetObjectCommandOutput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import type { CloudApiConfig } from "../config";

const toString = async (body: GetObjectCommandOutput["Body"]): Promise<string> => {
  if (!body) {
    return "";
  }
  if (typeof body === "string") {
    return body;
  }
  if (Buffer.isBuffer(body)) {
    return body.toString("utf8");
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as AsyncIterable<Buffer>) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
};

export class S3Store {
  private client;
  private drawingsBucket;
  private assetsBucket;

  constructor(config: CloudApiConfig) {
    this.client = new S3Client({
      region: config.region,
      endpoint: config.s3Endpoint,
      forcePathStyle: config.s3ForcePathStyle,
    });
    this.drawingsBucket = config.drawingsBucket;
    this.assetsBucket = config.assetsBucket;
  }

  async putDrawingJson(key: string, content: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.drawingsBucket,
        Key: key,
        Body: content,
        ContentType: "application/json",
      }),
    );
  }

  async getDrawingJson(key: string): Promise<string> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.drawingsBucket,
        Key: key,
      }),
    );
    return toString(result.Body);
  }

  async deleteDrawingJson(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.drawingsBucket,
        Key: key,
      }),
    );
  }

  async getAssetUploadUrl(key: string, contentType?: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.assetsBucket,
        Key: key,
        ContentType: contentType,
      }),
      { expiresIn: 60 * 10 },
    );
  }

  async getAssetDownloadUrl(key: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.assetsBucket,
        Key: key,
      }),
      { expiresIn: 60 * 10 },
    );
  }
}
