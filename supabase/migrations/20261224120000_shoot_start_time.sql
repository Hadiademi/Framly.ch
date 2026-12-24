-- When a shoot begins, if the client knows it already. The order form lets
-- them pick it by the light on the map; without it the shoot is "all day" as
-- before. Local Swiss time, so no time zone.
alter table public.shoots add column start_time time(0);

grant insert (start_time) on public.shoots to authenticated;
grant update (start_time) on public.shoots to authenticated;

-- Another hour matters to everyone who has offered, like another date does:
-- the function from 20261014120000, with start_time added to both rows.
create or replace function public.notify_shoot_progress()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_photographer uuid;
begin
  if old.status = 'open' and new.status = 'open'
     and (new.title, new.brief, new.type, new.discipline, new.location_city,
          new.location_postcode, new.canton, new.shoot_date, new.start_time,
          new.duration_hours, new.budget_min_chf, new.budget_max_chf)
         is distinct from
         (old.title, old.brief, old.type, old.discipline, old.location_city,
          old.location_postcode, old.canton, old.shoot_date, old.start_time,
          old.duration_hours, old.budget_min_chf, old.budget_max_chf) then
    insert into notifications (user_id, type, shoot_id, bid_id)
    select b.photographer_id, 'shoot_updated', new.id, b.id
    from bids b
    where b.shoot_id = new.id
      and b.status = 'pending'
      and not exists (
        select 1 from notifications n
        where n.user_id = b.photographer_id and n.type = 'shoot_updated'
          and n.shoot_id = new.id and n.read_at is null
      );
  elsif old.status = 'assigned' and new.status = 'completed'
        and new.accepted_bid_id is not null then
    select photographer_id into v_photographer
    from bids where id = new.accepted_bid_id;
    if v_photographer is not null then
      insert into notifications (user_id, type, shoot_id, bid_id)
      values (v_photographer, 'shoot_completed', new.id, new.accepted_bid_id);
    end if;
  end if;
  return new;
end;
$$;
