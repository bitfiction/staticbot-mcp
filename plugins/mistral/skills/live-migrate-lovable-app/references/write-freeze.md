# Lovable (Supabase) Write Freeze

Rehearse the whole sequence in phase 2, including the undo. Write each step out as SQL for the user to run in their own Supabase SQL editor; never ask for database credentials.

## 1. Capture the before-state (save the output in the state file)

Three read-only queries:

- **Table privileges of the API roles:** from `information_schema.role_table_grants`, the rows in schema `public` whose grantee is `anon`, `authenticated` or `service_role`, one line per grantee and table with its privilege types combined, ordered by table, then grantee.
- **Active scheduled jobs:** `jobid`, `jobname` and `schedule` of every active row in `cron.job`.
- **Writing functions that bypass table privileges:** the names of the functions in schema `public` that run as `SECURITY DEFINER` (`prosecdef` in `pg_proc`).

<!-- claude-plugin: omit -->
```sql
-- Table privileges for the API roles
select grantee, table_schema, table_name, string_agg(privilege_type, ',' order by privilege_type) as privs
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
group by 1, 2, 3 order by 3, 1;

-- Active scheduled jobs
select jobid, jobname, schedule from cron.job where active;

-- Writing functions that bypass table privileges
select p.proname from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prosecdef;
```
<!-- claude-plugin: end -->

If `cron` does not exist, there are no pg_cron jobs. For each `SECURITY DEFINER` function, decide with the user whether it writes and whether to `revoke execute ... from anon, authenticated` during the freeze. Some are read helpers used by RLS policies; revoking those breaks reads, which is acceptable during maintenance but must be undone.

## 2. Freeze

In one transaction:

- Revoke `insert`, `update`, `delete` and `truncate` on all tables in schema `public` from `anon`, `authenticated` and `service_role`.
- Add three restrictive policies on `storage.objects` for `anon` and `authenticated` that refuse every write: `staticbot_freeze_objects_insert` for insert, with a check that is always false, and `staticbot_freeze_objects_update` and `staticbot_freeze_objects_delete` for update and delete, with a condition that is always false.
- Set `active` to false on every active row of `cron.job`.

<!-- claude-plugin: omit -->
```sql
begin;
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated, service_role;

create policy staticbot_freeze_objects_insert on storage.objects as restrictive for insert to anon, authenticated with check (false);
create policy staticbot_freeze_objects_update on storage.objects as restrictive for update to anon, authenticated using (false);
create policy staticbot_freeze_objects_delete on storage.objects as restrictive for delete to anon, authenticated using (false);

update cron.job set active = false where active;
commit;
```
<!-- claude-plugin: end -->

`SELECT` stays granted, so exports and the Staticbot export function keep working. Remaining writers the SQL cannot stop: the auth service (sign-ups, password and profile changes), service-role storage uploads from edge functions, and anything connecting as `postgres`. List them in the writer table with their own control or an accepted-risk note.

## 3. Probe (expected: failure)

Give the user a probe to run themselves: an HTTP `PATCH` to `YOUR_PROJECT_URL/rest/v1/<table>?<owner_column>=eq.<test_user_id>` with the headers `apikey: YOUR_ANON_KEY`, `Authorization: Bearer YOUR_ACCESS_TOKEN`, `Content-Type: application/json` and `Prefer: return=minimal`, and the body `{"<harmless_column>": "<same value it already has>"}`. Write it out as a ready-to-run command for the HTTP tool the user has, with `YOUR_PROJECT_URL` and `YOUR_ANON_KEY` replaced by the project URL and its publishable (anon) key, both public values. The user replaces `YOUR_ACCESS_TOKEN` with the access token of a signed-in **non-admin** test account from their browser session and runs it themselves.

Choose a table and row the test user can normally update (for example their own profile). Run it once **before** the freeze and expect success (HTTP 204), then after it and expect `42501` / `permission denied for table`. An RLS message (`new row violates row-level security policy`) means the probe was invalid, not that the freeze works. Record both results.

## 4. Undo

Generate from the captured before-state; do not use a blanket `grant all`. In one transaction:

- For each captured row, grant the role back the write privileges it held on that `public` table, and only those (`insert`, `update`, `delete`, `truncate`).
- Drop the three `staticbot_freeze_objects_*` policies on `storage.objects`, if they exist.
- Source only, on recovery: set `active` to true on exactly the captured job IDs in `cron.job`.

<!-- claude-plugin: omit -->
```sql
begin;
-- one line per captured row, write privileges only, e.g.:
grant insert, update, delete, truncate on public.<table> to <role>;
drop policy if exists staticbot_freeze_objects_insert on storage.objects;
drop policy if exists staticbot_freeze_objects_update on storage.objects;
drop policy if exists staticbot_freeze_objects_delete on storage.objects;
-- source only, on recovery: reactivate exactly the captured jobs
update cron.job set active = true where jobid in (<captured jobids>);
commit;
```
<!-- claude-plugin: end -->

- **On the target after the final copy:** run everything except the cron step. Source job IDs are not target job IDs. At reopening use `operate_backend_workflows` with `ACTIVATE_SCHEDULES`, or the final handoff report's guarded activation SQL when supplied. Both run the same SQL, which preserves source-disabled jobs. Since this freeze marks originally active jobs disabled before export, reconcile the report with the captured pre-freeze state and agree any additional target-specific activation with the user before reopening. Never enable every target schedule.
- **On the source:** run it only for pre-write recovery, or when the recovery period ends.
