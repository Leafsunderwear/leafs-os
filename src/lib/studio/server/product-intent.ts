// "Make it the LEAFS boxer" only works when the model sees the real LEAFS product photos.
// When an edit asks for the LEAFS boxer and no product is ticked, add it (colour from the words).

const WANTS_LEAFS_PRODUCT = /\b(leafs|onze|our)\b.{0,40}\b(boxer|onderbroek|ondergoed|underwear|product)|\b(boxer|onderbroek|ondergoed|underwear)\b.{0,30}\b(van|of|from)\s+leafs\b/i;

export function productsFromInstructions(instructions: string): string[] {
  if (!WANTS_LEAFS_PRODUCT.test(instructions)) return [];
  return /\b(groen|groene|green)\b/i.test(instructions) ? ["boxer_green"] : ["boxer_black"];
}
