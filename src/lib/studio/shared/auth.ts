// Shared-password gate. Active only when STUDIO_PASSWORD is set (e.g. on Railway).
export const AUTH_COOKIE = "leafs_studio_auth";

export async function tokenFor(password: string) {
  const data = new TextEncoder().encode(`leafs-creative-studio:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
