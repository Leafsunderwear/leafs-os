import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import os from "node:os";
import path from "node:path";
import { customAlphabet } from "nanoid";
import { isPreview } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { Asset, Job, Project, Version } from "../shared/models";

/**
 * Supabase-backed store for the AI Studio.
 *
 * The studio engine works on an in-memory view of its records (`read()` / `mutate()`), as it did
 * when it was a standalone app. Here that view is scoped to one request (or one background job)
 * with AsyncLocalStorage: `withStore()` loads the records the work needs, and every `mutate()`
 * writes only the records that changed back to Postgres. All access goes through the signed-in
 * user's Supabase client, so Row Level Security (permission `studio.use`) applies to every read and write.
 */

export const newId = customAlphabet("0123456789abcdefghijklmnopqrstuvwxyz", 12);
const BUCKET = "studio";

export interface BrandSettings {
  /** Claims the AI may use in copy. Nothing else may be claimed. */
  approvedClaims: string[];
}

const DEFAULT_BRAND_SETTINGS: BrandSettings = {
  approvedClaims: [
    "30 dagen retour",
    "Gratis verzending vanaf €50 in Nederland en België",
    "Klantenservice antwoordt binnen 24 uur, 7 dagen per week",
    "Premium bamboe",
    "Tailleband krult niet om, ook niet na 50+ wasbeurten",
  ],
};

export interface DB {
  meta?: { seeded?: boolean; brand?: BrandSettings };
  assets: Record<string, Asset>;
  projects: Record<string, Project>;
  versions: Record<string, Version>;
  jobs: Record<string, Job>;
}

type Table = "assets" | "projects" | "versions" | "jobs";
interface Ctx {
  db: DB;
  /** JSON of each record as last loaded or written, to find what changed. */
  saved: Map<string, string>;
  lock: Promise<unknown>;
  supabase: Awaited<ReturnType<typeof createClient>>;
  /** Preview mode: everything lives in memory for this server process (never in production). */
  memory?: boolean;
}

const mem = globalThis as unknown as { __studioMemDb?: DB; __studioMemFiles?: Map<string, Buffer> };

const als = new AsyncLocalStorage<Ctx>();

function ctx(): Ctx {
  const c = als.getStore();
  if (!c) throw new Error("AI Studio store used outside withStore()");
  return c;
}

export interface Scope {
  /** Load this project with its versions and jobs, and every asset they refer to. */
  projectId?: string;
  /** Extra assets to load (e.g. ids sent in a new brief). */
  assetIds?: string[];
  /** Load all projects (dashboard and history lists). */
  allProjects?: boolean;
  /** Load all non-archived uploads and outputs (asset library). */
  library?: boolean;
}

const BRAND_KINDS = ["brand_logo", "brand_font", "product_ref"];

function briefAssetIds(o: { brief?: { source_asset_ids?: string[]; reference_asset_ids?: string[]; mask_asset_id?: string; ad?: { reference_ad_asset_id?: string } } }) {
  const b = o.brief;
  if (!b) return [];
  return [...(b.source_asset_ids ?? []), ...(b.reference_asset_ids ?? []), b.mask_asset_id, b.ad?.reference_ad_asset_id].filter(Boolean) as string[];
}

/** Runs `fn` with a fresh view of the records in `scope`. */
export async function withStore<T>(scope: Scope, fn: () => Promise<T>): Promise<T> {
  if (isPreview) {
    mem.__studioMemDb ??= { assets: {}, projects: {}, versions: {}, jobs: {} };
    mem.__studioMemFiles ??= new Map();
    return als.run({ db: mem.__studioMemDb, saved: new Map(), lock: Promise.resolve(), supabase: null as never, memory: true }, fn);
  }
  const supabase = await createClient();
  const db: DB = { assets: {}, projects: {}, versions: {}, jobs: {} };
  const saved = new Map<string, string>();
  const put = (table: Table, rows: { doc: unknown }[] | null) => {
    for (const r of rows ?? []) {
      const d = r.doc as { id: string };
      (db[table] as Record<string, unknown>)[d.id] = d;
      saved.set(`${table}:${d.id}`, JSON.stringify(d));
    }
  };

  const [brand, settings] = await Promise.all([
    supabase.from("studio_assets").select("doc").in("kind", BRAND_KINDS),
    supabase.from("studio_settings").select("doc").eq("key", "brand").maybeSingle(),
  ]);
  if (brand.error) throw new Error("You do not have access to the AI Studio.");
  put("assets", brand.data);
  db.meta = { seeded: (brand.data ?? []).length > 0, brand: (settings.data?.doc as BrandSettings | undefined) ?? undefined };

  const wantAssets = new Set(scope.assetIds ?? []);
  if (scope.projectId) {
    const [p, v, j, a] = await Promise.all([
      supabase.from("studio_projects").select("doc").eq("id", scope.projectId),
      supabase.from("studio_versions").select("doc").eq("project_id", scope.projectId),
      supabase.from("studio_jobs").select("doc").eq("project_id", scope.projectId),
      supabase.from("studio_assets").select("doc").eq("project_id", scope.projectId),
    ]);
    put("projects", p.data);
    put("versions", v.data);
    put("jobs", j.data);
    put("assets", a.data);
    for (const x of [...Object.values(db.projects), ...Object.values(db.jobs)]) for (const id of briefAssetIds(x)) wantAssets.add(id);
    for (const x of Object.values(db.versions)) for (const id of x.outputAssetIds) wantAssets.add(id);
  }
  if (scope.allProjects) {
    const [p, v, j] = await Promise.all([
      supabase.from("studio_projects").select("doc").order("updated_at", { ascending: false }).limit(300),
      supabase.from("studio_versions").select("doc").limit(3000),
      supabase.from("studio_jobs").select("doc").order("created_at", { ascending: false }).limit(3000),
    ]);
    put("projects", p.data);
    put("versions", v.data);
    put("jobs", j.data);
    for (const x of Object.values(db.projects)) for (const id of briefAssetIds(x)) wantAssets.add(id);
  }
  if (scope.library) {
    const a = await supabase.from("studio_assets").select("doc").in("kind", ["upload", "output"]).eq("archived", false)
      .order("created_at", { ascending: false }).limit(1000);
    put("assets", a.data);
  }
  const missing = [...wantAssets].filter((id) => !db.assets[id]);
  if (missing.length) put("assets", (await supabase.from("studio_assets").select("doc").in("id", missing)).data);

  return als.run({ db, saved, lock: Promise.resolve(), supabase }, fn);
}

/** Starts work that outlives the request (background jobs) with its own copy of the store. */
export function currentScopeClient() {
  return ctx().supabase;
}

export function read(): Readonly<DB> {
  return ctx().db;
}

async function persist(c: Ctx) {
  if (c.memory) return;
  const rows: Record<Table, { id: string; doc: unknown }[]> = { assets: [], projects: [], versions: [], jobs: [] };
  for (const table of Object.keys(rows) as Table[]) {
    for (const [id, rec] of Object.entries(c.db[table])) {
      const json = JSON.stringify(rec);
      if (c.saved.get(`${table}:${id}`) !== json) rows[table].push({ id, doc: rec });
    }
  }
  const s = c.supabase;
  const ops: PromiseLike<{ error: { message: string } | null }>[] = [];
  if (rows.projects.length) ops.push(s.from("studio_projects").upsert(rows.projects.map(({ id, doc }) => ({ id, doc, updated_at: (doc as Project).updatedAt }))));
  if (rows.versions.length) ops.push(s.from("studio_versions").upsert(rows.versions.map(({ id, doc }) => ({ id, doc, project_id: (doc as Version).projectId }))));
  if (rows.jobs.length) ops.push(s.from("studio_jobs").upsert(rows.jobs.map(({ id, doc }) => ({ id, doc, project_id: (doc as Job).projectId, status: (doc as Job).status, created_at: (doc as Job).createdAt }))));
  if (rows.assets.length) {
    ops.push(s.from("studio_assets").upsert(rows.assets.map(({ id, doc }) => {
      const a = doc as Asset;
      return { id, doc, kind: a.kind, project_id: a.projectId ?? null, archived: !!a.archived, storage_path: storagePath(a), created_at: a.createdAt };
    })));
  }
  const results = await Promise.all(ops);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(`Could not save to the database: ${failed.error.message}`);
  for (const table of Object.keys(rows) as Table[]) for (const r of rows[table]) c.saved.set(`${table}:${r.id}`, JSON.stringify(r.doc));
}

/** Serialize mutations within one request/job and write back what changed. */
export async function mutate<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
  const c = ctx();
  const run = c.lock.catch(() => {}).then(async () => {
    const result = await fn(c.db);
    await persist(c);
    return result;
  });
  c.lock = run;
  return run;
}

export function brandSettings(): BrandSettings {
  return read().meta?.brand ?? DEFAULT_BRAND_SETTINGS;
}

export async function saveBrandSettings(b: BrandSettings) {
  const c = ctx();
  if (c.memory) { c.db.meta = { ...(c.db.meta ?? {}), brand: b }; return; }
  const { error } = await c.supabase.from("studio_settings").upsert({ key: "brand", doc: b, updated_at: new Date().toISOString() });
  if (error) throw new Error("Could not save brand settings.");
  c.db.meta = { ...(c.db.meta ?? {}), brand: b };
}

/** Active product reference photos for the given products (newest first, max per product). */
export function productRefs(productIds: string[], perProduct = 3) {
  const all = Object.values(read().assets).filter((a) => a.kind === "product_ref" && !a.archived);
  return productIds.flatMap((pid) =>
    all.filter((a) => a.productIds?.includes(pid)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, perProduct),
  );
}

// ---- files -----------------------------------------------------------------

export function storagePath(a: Pick<Asset, "id" | "filename">) {
  return `${a.id}${path.extname(a.filename).toLowerCase() || ""}`;
}

const cache = new Map<string, Buffer>();

export async function readAssetBuffer(assetId: string): Promise<Buffer> {
  const hit = cache.get(assetId);
  if (hit) return hit;
  const c = ctx();
  if (c.memory) {
    const f = mem.__studioMemFiles?.get(assetId);
    if (!f) throw new Error(`Asset ${assetId} not found`);
    return f;
  }
  let a = c.db.assets[assetId];
  if (!a) {
    const { data } = await c.supabase.from("studio_assets").select("doc").eq("id", assetId).maybeSingle();
    if (!data) throw new Error(`Asset ${assetId} not found`);
    a = data.doc as Asset;
    c.db.assets[a.id] = a;
    c.saved.set(`assets:${a.id}`, JSON.stringify(a));
  }
  const { data, error } = await c.supabase.storage.from(BUCKET).download(storagePath(a));
  if (error || !data) throw new Error(`File for asset ${assetId} could not be loaded`);
  const buf = Buffer.from(await data.arrayBuffer());
  // Files never change once written; keep a few in memory for repeated thumbnails.
  if (buf.length < 4 * 1024 * 1024) {
    cache.set(assetId, buf);
    if (cache.size > 20) cache.delete(cache.keys().next().value!);
  }
  return buf;
}

/** Local file path for tools that need one (fonts for text rendering). Written to the temp folder. */
export async function filePath(assetId: string) {
  const a = read().assets[assetId];
  if (!a) throw new Error(`Asset ${assetId} not found`);
  const p = path.join(os.tmpdir(), "leafs-studio", storagePath(a));
  if (!fsSync.existsSync(p)) {
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, await readAssetBuffer(assetId));
  }
  return p;
}

export async function saveAsset(
  buf: Buffer,
  meta: Omit<Asset, "id" | "bytes" | "createdAt"> & { id?: string },
): Promise<Asset> {
  const id = meta.id ?? newId();
  const asset: Asset = { ...meta, id, bytes: buf.length, createdAt: new Date().toISOString() };
  const c = ctx();
  if (c.memory) mem.__studioMemFiles!.set(id, buf);
  else {
    const { error } = await c.supabase.storage.from(BUCKET).upload(storagePath(asset), buf, { contentType: meta.mime, upsert: false });
    if (error) throw new Error(`Could not store the file: ${error.message}`);
  }
  await mutate((db) => {
    db.assets[id] = asset;
  });
  cache.set(id, buf);
  return asset;
}

/** Registers a file that the browser already uploaded to storage at `uploadedPath`. */
export async function adoptUploadedFile(uploadedPath: string): Promise<Buffer> {
  if (ctx().memory) throw new Error("Uploads are not available in preview mode.");
  const { data, error } = await ctx().supabase.storage.from(BUCKET).download(uploadedPath);
  if (error || !data) throw new Error("The uploaded file could not be found. Upload it again.");
  return Buffer.from(await data.arrayBuffer());
}

/** First use: import the LEAFS product photos and logo files shipped in /studio-seed. */
export async function ensureSeeded() {
  if (read().meta?.seeded) return;
  if (ctx().memory) {
    ctx().db.meta = { ...(ctx().db.meta ?? {}), seeded: true };
  } else {
    // Claim the seed once, so two first visits at the same moment cannot import twice.
    const { error: claim } = await ctx().supabase.from("studio_settings").insert({ key: "seeded", doc: { at: new Date().toISOString() } });
    if (claim) return;
  }
  const dir = path.join(process.cwd(), "studio-seed");
  const manifestPath = path.join(dir, "manifest.json");
  if (!fsSync.existsSync(manifestPath)) return;
  const manifest = JSON.parse(fsSync.readFileSync(manifestPath, "utf8")) as {
    assets: (Omit<Asset, "id" | "bytes" | "createdAt" | "filename"> & { file: string })[];
  };
  for (const m of manifest.assets) {
    const src = path.join(dir, m.file);
    if (!fsSync.existsSync(src)) continue;
    const { file, ...rest } = m;
    await saveAsset(fsSync.readFileSync(src), { ...rest, filename: path.basename(file) });
  }
  const c = ctx();
  c.db.meta = { ...(c.db.meta ?? {}), seeded: true };
}

export const STUDIO_BUCKET = BUCKET;
