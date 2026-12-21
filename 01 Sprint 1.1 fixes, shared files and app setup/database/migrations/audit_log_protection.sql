-- WHAT IT DOES: makes the history log (audit_logs) permanent. Rows can be added,
-- but never changed or deleted. This is why the log can be trusted.
-- SYS-02: audit log entries cannot be edited or deleted.
-- Run once in the Supabase SQL Editor. Safe to run again.

-- The rule that blocks changes
create or replace function public.prevent_audit_log_change()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    -- Removing a staff account blanks its id on old entries (foreign key
    -- "on delete set null"). Nothing else about an entry may change.
    if new.user_id is null and (to_jsonb(new) - 'user_id') = (to_jsonb(old) - 'user_id') then
      return new;
    end if;
  end if;

  raise exception 'Audit log entries cannot be edited or deleted';
end;
$$;

-- Block editing and deleting
drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_log_change();

-- Block emptying the whole table
drop trigger if exists trg_audit_logs_no_truncate on public.audit_logs;
create trigger trg_audit_logs_no_truncate
  before truncate on public.audit_logs
  for each statement execute function public.prevent_audit_log_change();
