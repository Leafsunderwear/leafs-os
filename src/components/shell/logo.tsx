/**
 * The approved LEAFS logo files, served from the live webshop's theme assets until they are copied into
 * /public/brand. Never redrawn or recoloured (Brand Book): black version on light, white version on dark.
 */
const BLACK = process.env.NEXT_PUBLIC_LOGO_BLACK_URL ??
  "https://leafs-underwear.com/cdn/shop/t/11/assets/leafs-logo-black-transparent.png";
const WHITE = process.env.NEXT_PUBLIC_LOGO_WHITE_URL ??
  "https://leafs-underwear.com/cdn/shop/t/11/assets/leafs-logo-white.png";

export function Logo({ className = "h-5 w-auto" }: { className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={BLACK} alt="LEAFS" className={`${className} [[data-theme=dark]_&]:hidden`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={WHITE} alt="LEAFS" className={`${className} hidden [[data-theme=dark]_&]:block`} />
    </>
  );
}
