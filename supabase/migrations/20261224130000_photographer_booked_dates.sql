-- The days a photographer is booked on, for the calendar on their public
-- profile. accept_bid() refuses a second booking on the same day, but the
-- calendar only knew the days blocked by hand, so it promised a free day that
-- could not be booked. Shoots and bids stay private: like
-- photographer_completed_shoots_count(), this gives away nothing but the days.
create or replace function public.photographer_booked_dates(p_photographer_id uuid)
returns setof date
language sql stable security definer set search_path = public
as $$
  select distinct s.shoot_date
  from shoots s
  join bids b on b.id = s.accepted_bid_id
  where s.status = 'assigned'
    and b.photographer_id = p_photographer_id
    and s.shoot_date >= (now() at time zone 'Europe/Zurich')::date;
$$;

revoke execute on function public.photographer_booked_dates(uuid) from public;
grant execute on function public.photographer_booked_dates(uuid) to anon, authenticated;
