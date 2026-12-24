-- What a photographer's own offers were for. Once a shoot is given to someone
-- else its row is no longer theirs to read (shoots_select), so a declined
-- offer stood in their list and in their notifications without a name. This
-- gives back only what the offer was about: not who got it, not what became
-- of the shoot. One taken down by Framly stays hidden.
create or replace function public.my_offered_shoots()
returns table (
  id uuid,
  title text,
  location_city text,
  canton public.canton,
  shoot_date date,
  start_time time
)
language sql stable security definer set search_path = public
as $$
  select s.id, s.title, s.location_city, s.canton, s.shoot_date, s.start_time
  from bids b
  join shoots s on s.id = b.shoot_id
  where b.photographer_id = auth.uid()
    and not s.is_suspended;
$$;

revoke execute on function public.my_offered_shoots() from public, anon;
grant execute on function public.my_offered_shoots() to authenticated;
