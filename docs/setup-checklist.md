# Go-live checklist, Phase 1

Steps that need an account owner (Mitch or Nick). Nothing here is done automatically.

1. **Supabase**: done on the free plan (4 Dec 2026). Project `leafs-os` (ref `fymwvrbplhjkphvukctn`, Frankfurt) has both migrations applied; security advisor shows no issues. Before go-live: upgrade to Pro (daily backups, no pausing) and decide whether the klanttaal databank moves in.
2. **Google sign-in**: in Google Cloud (Workspace leafs-underwear.com) create an OAuth client of type "Web", authorised redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`; paste client ID and secret in Supabase → Authentication → Providers → Google.
3. **Supabase Auth settings**: Site URL `https://os.leafs-underwear.com`; redirect URLs `https://os.leafs-underwear.com/auth/callback` and the staging URL; custom SMTP (Resend) for invitation and sign-in emails.
4. **First Super Admins**: insert two pending invitations for mitch@ and nick@ with the `founder` role (SQL editor), then sign in with Google.
5. **Vercel**: create a team (Pro), import the GitHub repo `leafsunderwear/leafs-os`, set the four variables from `.env.example` per environment.
6. **Domain**: at GoDaddy add `CNAME os → cname.vercel-dns.com`, then add the domain in Vercel.
7. **Brand files**: copy the approved logo files into `public/brand/`; add Mont webfont files if licensed for app use.
