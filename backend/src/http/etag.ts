import { createHash } from "node:crypto";

/**
 * A strong ETag of a response body: the SHA-256 of the exact JSON sent. The
 * body carries the reader's marks and the time-based projection, so hashing
 * the body (not a write counter) is what keeps the tag honest.
 */
export function bodyEtag(body: string): string {
  return `"${createHash("sha256").update(body).digest("base64url")}"`;
}

/** Whether an `If-None-Match` header matches the tag (weak prefixes ignored, `*` matches). */
export function ifNoneMatchHits(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  if (header.trim() === "*") return true;
  return header
    .split(",")
    .map((tag) => tag.trim().replace(/^W\//, ""))
    .includes(etag);
}
