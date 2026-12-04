# Go-live checklist, Phase 1

Steps that need an account owner (Mitch or Nick). Nothing here is done automatically.

1. **Supabase**: approve reusing project `leafs-databank` as production (rename to "LEAFS OS", upgrade the organisation to Pro) and create a `leafs-os-staging` project in Frankfurt. Then: `supabase db push` to staging first, production after review.
2. **Google sign-in**: in Google Cloud (Workspace leafs-underwear.com) create an OAuth client of type "Web", authorised redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`; paste client ID and secret in Supabase → Authentication → Providers → Google.
3. **Supabase Auth settings**: Site URL `https://os.leafs-underwear.com`; redirect URLs `https://os.leafs-underwear.com/auth/callback` and the staging URL; custom SMTP (Resend) for invitation and sign-in emails.
4. **First Super Admins**: insert two pending invitations for mitch@ and nick@ with the `founder` role (SQL editor), then sign in with Google.
5. **Vercel**: create a team (Pro), import the GitHub repo `leafsunderwear/leafs-os`, set the four variables from `.env.example` per environment.
6. **Domain**: at GoDaddy add `CNAME os → cname.vercel-dns.com`, then add the domain in Vercel.
7. **Brand files**: copy the approved logo files into `public/brand/`; add Mont webfont files if licensed for app use.
