import type { Position } from "../shared/catalog";

// Image models cannot reproduce the LEAFS logo: they draw a look-alike. When someone asks for
// the logo in an edit, the official logo file is placed by the app instead (deterministic).

const LOGO = /\blogo('?s)?\b/i;

function positionFrom(text: string): Position | undefined {
  const t = text.toLowerCase();
  const v = /onder|bottom|beneden/.test(t) ? "bottom" : /boven|top/.test(t) ? "top" : /midden|center|centre/.test(t) ? "center" : undefined;
  const h = /links|left/.test(t) ? "left" : /rechts|right/.test(t) ? "right" : undefined;
  if (!v && !h) return undefined;
  if (v === "center" || !v) return h ? (`center_${h}` as Position) : "center";
  return `${v}_${h ?? "center"}` as Position;
}

export interface LogoIntent {
  /** The instructions ask for the logo. */
  wanted: boolean;
  /** Nothing else is asked: no AI edit is needed at all. */
  logoOnly: boolean;
  position?: Position;
  /** Instructions for the image model without the logo request. */
  rest: string;
}

export function logoIntent(instructions: string): LogoIntent {
  const sentences = instructions.split(/(?<=[.!?\n])\s+|\s+(?:en|and)\s+(?=(?:zet|plaats|voeg|add|put|place|haal|verwijder|maak|make|remove)\b)/i).map((s) => s.trim()).filter(Boolean);
  // "the right logo on the waistband" is about the product itself, not the logo overlay.
  const ON_PRODUCT = /waistband|tailleband|taille|band\b|boxer|onderbroek|ondergoed|product|stof|label/i;
  const logoParts = sentences.filter((s) => LOGO.test(s) && !ON_PRODUCT.test(s));
  if (!logoParts.length) return { wanted: false, logoOnly: false, rest: instructions };
  // "Remove the fake logo" is still an image edit; only adding/placing goes to the logo overlay.
  const removal = logoParts.filter((s) => /verwijder|weghalen|haal .*weg|remove|delete|get rid/i.test(s));
  const placing = logoParts.filter((s) => !removal.includes(s));
  if (!placing.length) return { wanted: false, logoOnly: false, rest: instructions };
  const rest = sentences.filter((s) => !placing.includes(s)).join(" ").trim();
  return { wanted: true, logoOnly: rest.length < 3, position: positionFrom(placing.join(" ")), rest };
}
