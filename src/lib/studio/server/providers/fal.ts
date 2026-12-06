import "server-only";

// Minimal fal.ai queue client (REST). https://docs.fal.ai/model-endpoints/queue

export class ProviderNotConfigured extends Error {
  constructor(public provider: string, message: string) {
    super(message);
  }
}

export function falConfigured() {
  return !!process.env.FAL_KEY;
}

function key() {
  const k = process.env.FAL_KEY;
  if (!k) {
    throw new ProviderNotConfigured(
      "fal",
      "This step needs an AI image model. FAL_KEY is not set on the server (Vercel → Settings → Environment Variables). Nothing was generated.",
    );
  }
  return k;
}

export function toDataUri(buf: Buffer, mime = "image/png") {
  return `data:${mime};base64,${buf.toString("base64")}`;
}

interface QueueSubmit {
  request_id: string;
  status_url: string;
  response_url: string;
}

export async function runFal(
  modelId: string,
  input: Record<string, unknown>,
  onProgress?: (msg: string) => void,
  timeoutMs = 4 * 60 * 1000, // stays inside the 5-minute serverless limit
): Promise<unknown> {
  const headers = { Authorization: `Key ${key()}`, "Content-Type": "application/json" };
  const base = process.env.FAL_QUEUE_URL || "https://queue.fal.run";
  const submit = await fetch(`${base}/${modelId}`, { method: "POST", headers, body: JSON.stringify(input) });
  if (!submit.ok) throw new Error(`fal ${modelId} submit failed (${submit.status}): ${await submit.text()}`);
  const q = (await submit.json()) as QueueSubmit;
  const started = Date.now();
  let delay = 1000;
  while (true) {
    if (Date.now() - started > timeoutMs) throw new Error(`fal ${modelId} timed out`);
    await new Promise((r) => setTimeout(r, delay));
    delay = Math.min(delay * 1.4, 5000);
    const st = await fetch(q.status_url, { headers });
    if (!st.ok) throw new Error(`fal ${modelId} status failed (${st.status})`);
    const s = (await st.json()) as { status: string; queue_position?: number };
    if (s.status === "IN_QUEUE") onProgress?.(`In queue${s.queue_position != null ? ` (#${s.queue_position})` : ""}`);
    if (s.status === "IN_PROGRESS") onProgress?.("Processing");
    if (s.status === "COMPLETED") break;
  }
  const res = await fetch(q.response_url, { headers });
  if (!res.ok) throw new Error(`fal ${modelId} result failed (${res.status}): ${await res.text()}`);
  return res.json();
}

/** Extract image URLs from typical fal responses ({images:[{url}]} or {image:{url}}). */
export function imageUrls(result: unknown): string[] {
  const r = result as { images?: { url: string }[]; image?: { url: string } };
  if (Array.isArray(r.images)) return r.images.map((i) => i.url);
  if (r.image?.url) return [r.image.url];
  throw new Error("Model returned no images");
}

export async function download(url: string): Promise<Buffer> {
  if (url.startsWith("data:")) return Buffer.from(url.split(",")[1], "base64");
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Download failed (${r.status})`);
  return Buffer.from(await r.arrayBuffer());
}
