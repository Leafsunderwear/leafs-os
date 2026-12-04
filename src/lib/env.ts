/**
 * Environment access in one place.
 * Preview mode renders the interface with labelled demonstration data and no backend.
 * It can never be on in a production build.
 */
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

export const isPreview =
  process.env.NODE_ENV !== "production" && process.env.LEAFS_PREVIEW === "1";

export const isConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const companyEmailDomain = "leafs-underwear.com";
