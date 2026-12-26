-- =====================================================================
-- The names on a report card
-- =====================================================================
-- A class teacher makes the report cards of their class. The card has the initials of the
-- teacher of each subject, and the name of the class teacher. Since 20261225130000 a teacher
-- may not read the staff list or the lessons of others, so on their cards that column would
-- be empty. This gives just the names, and only for a class that someone has to do with.
--
-- Run 20261225130000 first: my_schools() and my_classes() come from there.
-- Safe to run more than once. Until it has run, the app reads the tables itself, and the
-- column is empty for a class teacher.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.get_class_staff(p_school_id UUID, p_level_id TEXT)
RETURNS TABLE (subject_id UUID, stream_id UUID, full_name TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH may AS (
    SELECT p_school_id IN (SELECT public.my_schools('academics.see'))
      OR EXISTS (SELECT 1 FROM public.my_classes() c WHERE c.school_id = p_school_id AND c.level_id = p_level_id) AS it
  )
  -- Without a subject: the class teacher.
  SELECT NULL::uuid, c.stream_id, st.full_name::text
  FROM class_teachers c JOIN staff st ON st.id = c.staff_id AND st.school_id = c.school_id
  WHERE c.school_id = p_school_id AND c.level_id = p_level_id AND (SELECT it FROM may)
  UNION ALL
  SELECT t.subject_id, t.stream_id, st.full_name::text
  FROM teacher_assignments t JOIN staff st ON st.id = t.teacher_staff_id AND st.school_id = t.school_id
  WHERE t.school_id = p_school_id AND t.level_id = p_level_id AND (SELECT it FROM may)
$$;

REVOKE ALL ON FUNCTION public.get_class_staff(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_class_staff(UUID, TEXT) TO authenticated;
