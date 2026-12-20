-- A client may leave the budget open ("Noch unklar"): both columns null.
-- Replaces three separate checks (names read from the live catalog):
--   shoots_budget_min_chf_check (min > 0), budget_range (max >= min),
--   shoots_budget_max_ceiling (max <= 1000000)
-- with one check: both null, or both set and sane. Grants are unchanged.
alter table public.shoots alter column budget_min_chf drop not null;
alter table public.shoots alter column budget_max_chf drop not null;

alter table public.shoots drop constraint shoots_budget_min_chf_check;
alter table public.shoots drop constraint budget_range;
alter table public.shoots drop constraint shoots_budget_max_ceiling;

alter table public.shoots add constraint shoots_budget_check check (
  (budget_min_chf is null and budget_max_chf is null)
  or (
    budget_min_chf is not null and budget_max_chf is not null
    and budget_min_chf > 0
    and budget_max_chf >= budget_min_chf
    and budget_max_chf <= 1000000
  )
);
