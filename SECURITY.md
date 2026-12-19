# Security

Keep all real account data, invitation and public-link tokens, database backups,
OAuth secrets and environment files out of GitHub.

Use a separate Supabase project when testing. The public browser client must
only use that project's publishable key. The service-role key belongs in the
trusted Edge Function runtime. Keep database RLS enabled and do not grant
client execution rights to server-only write functions.

Report suspected vulnerabilities privately to the repository maintainer through
GitHub's private vulnerability reporting feature if enabled, or another private
contact method. Include a minimal reproduction using synthetic records. Avoid
publishing credentials, production URLs containing tokens or real club data in
an issue.

Before deployment, run the automated checks and verify access boundaries with
separate test accounts in a disposable cloud project.
