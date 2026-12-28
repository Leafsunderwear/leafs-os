// "New Website Image" makes a new picture; an uploaded image is only inspiration there. When
// someone uploads one image and asks to keep it the same ("verander verder niks", "alleen de
// achtergrond aanpassen"), they mean: edit this image. Detect that, so it never turns into a
// brand-new picture again.

const KEEP_SAME = [
  /\b(hetzelfde|identiek|gelijk)\b/i,
  /verander (verder )?(niks|niets)/i,
  /(niks|niets) (anders )?(veranderen|aanpassen|wijzigen)/i,
  /\balleen (de|het|die|dat)?\s*\w+.*\b(aan(passen)?|veranderen|wijzigen|weg(halen)?)\b/i,
  /\b(keep|leave) (everything|it|the rest|all)( else)? (the )?(same|identical|unchanged|as is)/i,
  /\bonly change\b/i,
  /\b(don'?t|do not) change (anything|the rest)/i,
];

export function wantsEditOfReference(instructions: string): boolean {
  return KEEP_SAME.some((re) => re.test(instructions));
}
