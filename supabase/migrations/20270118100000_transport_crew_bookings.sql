-- =====================================================================
-- Transport, step 7: the crew sees where their bus goes beside the school run
--
-- In the bus app: the matches and outings of the coming two weeks, of the bus they are on, and those
-- that they drive with another bus. To read only; the transport office books, moves and calls off.
--
-- Can run twice. After 20270117100000. The bus app works without it, and then shows no bookings.
-- =====================================================================

-- is_mine: they drive it themselves. Times are those of the clock at school, such as '2026-07-22T07:30'.
CREATE OR REPLACE FUNCTION public.get_transport_crew_bookings(p_staff_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me    RECORD;
  v_today DATE := transport_today();
BEGIN
  -- The same rule as in get_transport_crew_day().
  SELECT c.bus_id, c.school_id INTO v_me FROM staff st JOIN transport_crew c ON c.staff_id = st.id AND c.school_id = st.school_id
  WHERE st.id = p_staff_id AND st.auth_user_id = auth.uid() AND st.school_id IN (SELECT public.my_schools('transport.own'));
  IF NOT FOUND THEN RAISE EXCEPTION 'You are not in the crew of a bus' USING ERRCODE = '42501'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', k.id, 'what', k.what, 'place', k.place, 'starts', to_char(k.starts, 'YYYY-MM-DD"T"HH24:MI'), 'ends', to_char(k.ends, 'YYYY-MM-DD"T"HH24:MI'),
      'people', k.people, 'contact', k.contact, 'note', k.note, 'bus', b.name, 'plate', b.plate, 'driver', d.full_name, 'isMine', COALESCE(k.driver_id = p_staff_id, false)) ORDER BY k.starts, k.id), '[]')
    FROM transport_bookings k JOIN transport_buses b ON b.id = k.bus_id LEFT JOIN staff d ON d.id = k.driver_id
    WHERE k.school_id = v_me.school_id AND k.state = 'booked' AND k.ends >= v_today AND k.starts < v_today + 15 AND (k.driver_id = p_staff_id OR k.bus_id = v_me.bus_id));
END;
$$;

REVOKE ALL ON FUNCTION public.get_transport_crew_bookings(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_transport_crew_bookings(UUID) TO authenticated;
NOTIFY pgrst, 'reload schema';
