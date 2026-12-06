import { requireStudio } from "@/lib/studio/server/page-guard";
import { Workspace } from "@/components/studio/Workspace";
import { CATEGORIES, getCreativeType, type CategoryId, type ProductionMode } from "@/lib/studio/shared/catalog";

export default async function CreatePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const blocked = await requireStudio();
  if (blocked) return blocked;
  const sp = await searchParams;
  const type = sp.type && getCreativeType(sp.type) ? sp.type : undefined;
  const modes: ProductionMode[] = ["create_new", "edit_existing", "create_variations"];
  let mode = modes.includes(sp.mode as ProductionMode) ? (sp.mode as ProductionMode) : "edit_existing";
  if (type && !getCreativeType(type)!.modes.includes(mode)) mode = getCreativeType(type)!.modes[0];
  const category = CATEGORIES.some((c) => c.id === sp.category) ? (sp.category as CategoryId) : undefined;
  return <Workspace key={`${mode}-${type}-${category}`} initialMode={mode} initialType={type} category={category} />;
}
