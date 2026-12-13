import crypto from "crypto";
import { ApiError } from "./middleware.ts";

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 4 * 1024 * 1024;

export function cloudinaryConfigured(): boolean {
  return Boolean(
    process.env["CLOUDINARY_CLOUD_NAME"] &&
      process.env["CLOUDINARY_API_KEY"] &&
      process.env["CLOUDINARY_API_SECRET"]
  );
}

/** Validates a base64 image data URL and returns its mime type and decoded size. */
export function validateImageDataUrl(dataUrl: unknown): { mime: string; bytes: number } {
  if (typeof dataUrl !== "string") {
    throw new ApiError(400, "dataUrl must be a string.", "VALIDATION_ERROR");
  }
  const match = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match || !ALLOWED_MIME.has(match[1])) {
    throw new ApiError(400, "Only JPEG, PNG or WebP images are allowed.", "VALIDATION_ERROR");
  }
  const bytes = Math.floor((match[2].length * 3) / 4);
  if (bytes > MAX_BYTES) {
    throw new ApiError(413, "Image must be 4MB or smaller.", "PAYLOAD_TOO_LARGE");
  }
  return { mime: match[1], bytes };
}

/** Signed server-side upload to Cloudinary; the API secret never reaches the browser. */
export async function uploadPosterToCloudinary(dataUrl: string): Promise<string> {
  if (!cloudinaryConfigured()) {
    throw new ApiError(503, "Image storage is not configured.", "STORAGE_UNAVAILABLE");
  }
  const cloud = process.env["CLOUDINARY_CLOUD_NAME"]!;
  const apiKey = process.env["CLOUDINARY_API_KEY"]!;
  const secret = process.env["CLOUDINARY_API_SECRET"]!;

  const timestamp = String(Math.floor(Date.now() / 1000));
  const folder = "ctech-cinema/posters";
  const signature = crypto
    .createHash("sha1")
    .update(`folder=${folder}&timestamp=${timestamp}${secret}`)
    .digest("hex");

  const form = new FormData();
  form.set("file", dataUrl);
  form.set("api_key", apiKey);
  form.set("timestamp", timestamp);
  form.set("folder", folder);
  form.set("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    throw new ApiError(502, "Image storage rejected the upload.", "STORAGE_ERROR");
  }
  const json = (await res.json()) as { secure_url?: string };
  if (!json.secure_url) {
    throw new ApiError(502, "Image storage returned no URL.", "STORAGE_ERROR");
  }
  return json.secure_url;
}

export function isTrustedImageUrl(url: unknown): url is string {
  return typeof url === "string" && /^https:\/\/res\.cloudinary\.com\//.test(url);
}
