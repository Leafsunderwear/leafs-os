import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { siteUrl } from "@/lib/env";

/** Personal invite links (no email needed). Only the SHA-256 of the token is stored. */
export function newInviteToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token), url: `${siteUrl}/join?t=${token}` };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
