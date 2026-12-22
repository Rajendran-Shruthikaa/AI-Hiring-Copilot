-- A database safety rule: a CV cannot be read until consent is recorded.

begin;

-- Remove the older, stricter rule that blocked every upload
do $$
declare
  t record;
begin
  for t in
    select tg.tgname
    from pg_trigger tg
    join pg_proc p on p.oid = tg.tgfoid
    where tg.tgrelid = 'public.cv_documents'::regclass
      and not tg.tgisinternal
      and p.prosrc ilike '%consent is required for CV processing%'
  loop
    execute format('drop trigger %I on public.cv_documents', t.tgname);
  end loop;
end $$;

create or replace function public.require_consent_to_read_cv()
-- The new rule: raise an error if a CV is being read and there is no consent
returns trigger
language plpgsql
as $$
declare
  reads_the_file boolean;
begin
  if tg_op = 'INSERT' then
    reads_the_file := new.processing_status <> 'pending' or new.extracted_text is not null;
  else
    reads_the_file :=
      (new.processing_status in ('processing', 'completed')
        and new.processing_status is distinct from old.processing_status)
      or (new.extracted_text is not null and new.extracted_text is distinct from old.extracted_text);
  end if;

  if reads_the_file and not exists (
    select 1
    from public.applications a
    where a.id = new.application_id
      and a.ai_consent
      and a.consent_withdrawn_at is null
  ) then
    raise exception 'Candidate consent is required for CV processing';
  end if;

  -- Attach the rule to the CV table
  return new;
end;
$$;

drop trigger if exists trg_cv_consent_to_read on public.cv_documents;
create trigger trg_cv_consent_to_read
  before insert or update on public.cv_documents
  for each row execute function public.require_consent_to_read_cv();

commit;

-- Check: should list trg_cv_consent_to_read and no older consent trigger.
select tg.tgname as trigger, p.proname as function
from pg_trigger tg
join pg_proc p on p.oid = tg.tgfoid
where tg.tgrelid = 'public.cv_documents'::regclass and not tg.tgisinternal;
