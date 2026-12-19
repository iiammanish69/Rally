# Database and authentication setup

Use a **new, empty Supabase project** for development. Do not execute the initial
schema against an existing installation or the portfolio website's database.

## Database

Open the new project's SQL Editor and run these files individually and in this
order, as the project database owner. Each migration is applied once.

1. [schema.sql](../supabase/schema.sql) — core club tables, RLS, workspace
   membership, invitations, badminton results and the transactional RPC.
2. [multi.sql](../supabase/multi.sql) — multi-sport result tables, custom game
   definitions and authorized feed and write functions.
3. [public-sync.sql](../supabase/public-sync.sql) — data-free refresh broadcasts
   for public links. Supabase Realtime must be available.
4. [import_device.sql](../supabase/import_device.sql) — optional legacy
   device-club import for badminton records. Keep a separate backup before
   migration. The baseline import does not migrate multi-sport result sheets.

`upgrade-rosters.sql` is a compatibility patch for the old device database.
The initial schema already contains roster editing support.

Enable Realtime on `public.workspaces` in the `supabase_realtime` publication.
The schema adds the table when that publication exists. If the publication is
absent, create it as the database owner:

```sql
create publication supabase_realtime for table public.workspaces;
```

Keep row-level security enabled and the default API role privileges restricted.
The Supabase client reads via authorized functions. Do not expose
`rally_write` to the anonymous or authenticated role.

## Edge Function

Install and authenticate the [Supabase CLI](https://supabase.com/docs/guides/cli)
using your own account. From the repository root, deploy to the **new**
project (replace the placeholder):

```sh
supabase functions deploy rally-score --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

The function validates the bearer token using Supabase Auth before validating
the scoring sheet and invoking the server-only database operation. The runtime
uses Supabase-managed environment variables for its URL, anon key and service
role key. Keep these server credentials out of the frontend, Git and logs.

## Authentication and redirects

1. Enable Email under Authentication providers and configure confirmation mail.
2. In Authentication → URL Configuration, set Site URL to the origin of your
   own deployment. Add `http://localhost:5173/` for development and the exact
   HTTPS origin for your deployment (with a trailing slash).
3. For Google, create a Web application OAuth client in Google Cloud. Add the
   callback URL displayed in your Supabase Google provider settings to the
   OAuth client's authorized redirect URIs. Enter the client ID and secret in
   **Supabase provider settings**, never in Vite.
4. Copy the new project's URL and publishable key into `.env.local`. Keep
   both values out of public Git. With both blank, RALLY uses the device demo.
5. Sign in and create a test club. Invite a second account as editor and a third
   as viewer. Verify private and public links, access revocation, match writes,
   session persistence, and updates after reconnecting.

Public links expose intended club content such as roster names, photos, scores
and notes. Share only with the desired audience. Account email addresses,
invitation tokens, creator IDs and private membership lists are excluded by
the public feed. Disabling a link revokes subsequent reads but cannot retract
copies people have already saved.

## Hosting

For Netlify, import your repository and keep its root as the base directory.
`netlify.toml` configures Node 24, `npm run build` and the `dist` output.
Add the client environment variables in Netlify's build settings and trigger
a new build. Set the new site's exact URL in Supabase Auth settings.
Other static hosts can serve the same output; hash-based routes work after reload.

For production use, configure independent backups and test restorations, rate
limits, provider quotas and monitoring. Separate demo and production projects.
