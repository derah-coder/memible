# Impact

The owner's page: how many people use Memible and how much they practise. It needs two things that
are set up in Lovable, not here.

1. The migration below. Run it exactly as it is.
2. A secret called `OWNER_EMAIL`: the email the owner signs in with through "Back up". Never write
   that address in the code or in a migration, because this repository is public.

## Migration

```sql
-- One row for everyone who uses Memible. The id is random and says nothing about who it is.
CREATE TABLE public.count_people (
  id uuid PRIMARY KEY,
  since date NOT NULL DEFAULT current_date,
  verses integer NOT NULL DEFAULT 0,
  heart integer NOT NULL DEFAULT 0
);

-- How many words they said on each day.
CREATE TABLE public.count_days (
  person uuid NOT NULL REFERENCES public.count_people(id) ON DELETE CASCADE,
  day date NOT NULL,
  words integer NOT NULL DEFAULT 0,
  PRIMARY KEY (person, day)
);

-- Only the server can read or write these, so there are no policies on purpose.
ALTER TABLE public.count_people ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.count_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.count_people, public.count_days FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.count_people, public.count_days TO service_role;

-- Saves how much someone practised. p_was is an id they no longer use, so it is forgotten.
CREATE FUNCTION public.count_me(
  p_person uuid, p_was uuid, p_verses integer, p_heart integer, p_days jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_was IS DISTINCT FROM p_person THEN
    DELETE FROM public.count_people WHERE id = p_was;
  END IF;
  IF p_person IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO public.count_people AS mine (id, verses, heart)
  VALUES (p_person, p_verses, p_heart)
  ON CONFLICT (id) DO UPDATE SET verses = excluded.verses, heart = excluded.heart;
  INSERT INTO public.count_days AS mine (person, day, words)
  SELECT p_person, one.key::date, one.value::integer FROM jsonb_each_text(p_days) AS one
  ON CONFLICT (person, day) DO UPDATE SET words = greatest(mine.words, excluded.words);
END;
$$;

-- Everything on the owner's page. The owner's own practice is left out.
CREATE FUNCTION public.impact(p_owner uuid, p_today date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH people AS (
    SELECT * FROM public.count_people AS one
    WHERE NOT EXISTS (
      SELECT 1 FROM public.backups
      WHERE user_id = p_owner AND progress->>'person' = one.id::text
    )
  ),
  days AS (
    SELECT one.* FROM public.count_days AS one JOIN people ON people.id = one.person
    WHERE one.words > 0
  ),
  weeks AS (
    SELECT date_trunc('week', p_today)::date - 7 * back AS monday
    FROM generate_series(7, 0, -1) AS back
  ),
  signed AS (
    -- Someone who typed an email but never opened what was sent to it isn't confirmed.
    SELECT u.email, u.created_at::date AS joined, u.email_confirmed_at IS NOT NULL AS confirmed, (
      -- People write their own backup, so anything could be in there.
      SELECT max(day) FROM jsonb_object_keys(
        CASE jsonb_typeof(b.progress->'wordsByDay') WHEN 'object' THEN b.progress->'wordsByDay' END
      ) AS day WHERE day ~ '^\d{4}-\d{2}-\d{2}$'
    ) AS last
    FROM auth.users AS u LEFT JOIN public.backups AS b ON b.user_id = u.id
    WHERE u.email IS NOT NULL AND u.id <> p_owner
  )
  SELECT jsonb_build_object(
    'since', (SELECT min(since) FROM public.count_people),
    'opened', (SELECT count(*) FROM people),
    'practised', (SELECT count(DISTINCT person) FROM days),
    'returned', (
      SELECT count(*) FROM (SELECT person FROM days GROUP BY person HAVING count(*) > 1) AS one
    ),
    'verses', (SELECT coalesce(sum(verses), 0) FROM people),
    'heart', (SELECT coalesce(sum(heart), 0) FROM people),
    'words', (SELECT coalesce(sum(words), 0) FROM days),
    'weeks', (
      SELECT jsonb_agg(jsonb_build_object('monday', monday, 'people', (
        SELECT count(DISTINCT person) FROM days WHERE day >= monday AND day < monday + 7
      )) ORDER BY monday) FROM weeks
    ),
    'signedUp', (SELECT count(*) FROM signed WHERE confirmed),
    'signed', (
      SELECT coalesce(jsonb_agg(to_jsonb(one) ORDER BY one.joined DESC, one.email), '[]')
      FROM (SELECT * FROM signed ORDER BY joined DESC, email LIMIT 100) AS one
    )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.count_me(uuid, uuid, integer, integer, jsonb)
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.impact(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.count_me(uuid, uuid, integer, integer, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.impact(uuid, date) TO service_role;
```
