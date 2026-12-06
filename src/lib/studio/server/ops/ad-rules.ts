import type { AdAdjustments } from "../providers/claude";

/** Fallback when Claude is not connected: simple Dutch/English keyword rules. */
export function ruleAdjust(instructions: string, cur: AdAdjustments): AdAdjustments {
  const t = ` ${instructions.toLowerCase()} `;
  const out = { ...cur, regenerate_product: false, product_direction: "", summary: "" };
  const notes: string[] = [];
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  const productWords = ["product", "boxer", "onderbroek", "ondergoed", "underwear", "brief"];
  const textWords = ["tekst", "text", "headline", "kop", "titel", "letters"];
  const bigger = ["groter", "groot in beeld", "groot", "bigger", "larger", "vergroot", "meer ruimte vullen", "voller", "fill"];
  const smaller = ["kleiner", "smaller", "verklein"];
  const mentionsText = has(...textWords);
  const mentionsProduct = has(...productWords) || !mentionsText;
  if (has(...bigger)) {
    if (mentionsText && !has(...productWords)) { out.text_scale = Math.min(1.5, cur.text_scale * 1.15); notes.push("tekst groter"); }
    else if (mentionsProduct) { out.product_scale = Math.min(2, cur.product_scale * 1.25); notes.push("product groter"); }
  }
  if (has(...smaller)) {
    if (mentionsText && !has(...productWords)) { out.text_scale = Math.max(0.6, cur.text_scale / 1.15); notes.push("tekst kleiner"); }
    else if (mentionsProduct) { out.product_scale = Math.max(0.5, cur.product_scale / 1.25); notes.push("product kleiner"); }
  }
  if (has(" links", " left", "naar links")) { out.product_offset_x = Math.max(-0.4, cur.product_offset_x - 0.08); notes.push("product naar links"); }
  if (has(" rechts", " right", "naar rechts")) { out.product_offset_x = Math.min(0.4, cur.product_offset_x + 0.08); notes.push("product naar rechts"); }
  if (has("omhoog", "hoger", " higher", " up ", "move up")) { out.product_offset_y = Math.max(-0.4, cur.product_offset_y - 0.06); notes.push("product omhoog"); }
  if (has("omlaag", "lager", " lower", " down ")) { out.product_offset_y = Math.min(0.4, cur.product_offset_y + 0.06); notes.push("product omlaag"); }
  if (has("witte achtergrond", "white background", "achtergrond wit")) { out.background = "pure_white"; notes.push("witte achtergrond"); }
  if (has("zwarte achtergrond", "black background", "achtergrond zwart")) { out.background = "midnight_black"; notes.push("zwarte achtergrond"); }
  if (has("groene achtergrond", "green background", "achtergrond groen")) { out.background = "leafs_green"; notes.push("groene achtergrond"); }
  if (notes.length === 0) {
    out.regenerate_product = true;
    out.product_direction = instructions;
    notes.push("instructie doorgegeven aan het productbeeld");
  }
  out.summary = notes.join(", ");
  return out;
}
