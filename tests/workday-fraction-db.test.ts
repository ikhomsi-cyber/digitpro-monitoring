import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { it, expect } from 'vitest';
it('migrates existing days as full, saves atomically and isolates owners', async () => {
  const db = new PGlite();
  const owner = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
      insert into auth.users values('${owner}'),('${other}');`);
    await db.exec(await readFile('supabase/migrations/20260511120000_billable_work_days.sql','utf8'));
    await db.exec(`grant select,insert,update,delete on public.billable_work_days,public.user_billable_settings to authenticated;
      insert into public.billable_work_days(user_id,work_date) values('${owner}','2027-01-04'),('${other}','2027-01-04');`);
    await db.exec(await readFile('supabase/migrations/20261224075419_billable_half_days.sql','utf8'));
    const fractions = async () => (await db.query<{ total: string }>('select sum(day_fraction)::text as total from public.billable_work_days')).rows[0].total;
    expect(await fractions()).toBe('2');
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${owner}';`);
    await db.query(`select public.replace_workday_selection('[{"work_date":"2027-01-04","day_fraction":0.5},{"work_date":"2027-01-05","day_fraction":1}]',940)`);
    expect(await fractions()).toBe('1.5');
    await expect(db.query(`select public.replace_workday_selection('[{"work_date":"2027-01-04","day_fraction":0.3}]',940)`)).rejects.toThrow();
    expect(await fractions()).toBe('1.5');
    await db.exec(`set request.jwt.claim.sub='${other}'`);
    expect(await fractions()).toBe('1');
    await db.exec('reset role; set role anon;');
    await expect(db.query(`select public.replace_workday_selection('[]',940)`)).rejects.toThrow();
  } finally { await db.close(); }
}, 30_000);
