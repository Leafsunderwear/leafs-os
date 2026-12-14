import "server-only";
import type { Access } from "@/lib/permissions";
import type { Source } from "@/lib/integrations/types";
import type { Department } from "@/lib/types";

/** Mirror of app.can_read_source (the database enforces it; this only decides what to show). */
export function sourceVisibility(access: Access, departments: Department[]): Record<Source, boolean> {
  const cs = departments.find((d) => d.slug === "customer-success")?.id;
  const all = access.canAnywhere("commandcenter.read");
  const marketing = all || access.canAnywhere("commandcenter.read_marketing");
  return { shopify: marketing, klaviyo: marketing, meta: marketing, commslayer: all || access.can("cs.read", cs) };
}
