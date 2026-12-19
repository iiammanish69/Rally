import { PGlite } from "@electric-sql/pglite";
import sql from "../supabase/schema.sql?raw";
import upgrade from "../supabase/upgrade-rosters.sql?raw";
import multi from "../supabase/multi.sql?raw";
import { validate } from "./engine";
export const boot = `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text);
insert into auth.users values('00000000-0000-4000-8000-000000000001','Device owner');
create function auth.uid() returns uuid language sql as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;`;
async function open() {
  const db = await PGlite.create("idb://rally-v1");
  if (
    !(await db.query("select from pg_namespace where nspname='auth'")).rows
      .length
  )
    await db.exec(boot + sql);
  else await db.exec(upgrade);
  if (
    !(await db.query("select from pg_class where relname='rally_results'")).rows
      .length
  )
    await db.exec("create role service_role;" + multi);
  return db;
}
let db: ReturnType<typeof open>;
export async function local(op: string, w: string | null, p: unknown) {
  const d = await (db ??= open());
  if (["custom", "saveSport", "archiveSport"].includes(op))
    return (
      await d.query<{ v: string }>(
        "select rally_write(auth.uid(),$1,$2,$3) v",
        [w, op, JSON.stringify(validate(op, p))],
      )
    ).rows[0].v;
  return (
    await d.query<{ v: unknown }>(
      ["read", "public"].includes(op)
        ? "select rally_feed($1,$2,$3) v"
        : "select rally($1,$2,$3) v",
      [op, w, JSON.stringify(p)],
    )
  ).rows[0].v;
}
