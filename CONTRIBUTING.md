# Contributing

Issues and focused pull requests are welcome once the repository is published.
Discuss changes to scoring rules, permissions or database migrations before
implementing them.

- Use Node.js 24 and install dependencies with `npm ci`.
- Use a disposable Supabase project or the device-only mode. Never use live
  club records, production keys or real account information in tests, fixtures,
  screenshots or issue reports.
- Add tests for scoring behavior, authorization, migration compatibility and
  retry handling as appropriate.
- Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.
- Keep changes focused and use Conventional Commits, for example
  `fix(scoring): validate completed sets`.
- Describe test evidence and any schema or configuration changes in the pull
  request. Do not commit environment files, database exports or generated output.

Report security issues privately through the repository owner's GitHub contact
channel. Avoid publishing exploitation details or affected club information.
See the README for the licensing status.
