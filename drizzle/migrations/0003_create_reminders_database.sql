-- The key every reminder is signed with. There is only ever one.
CREATE TABLE public.reminder_key (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  key jsonb NOT NULL
);

-- When to wake which phone. An address says nothing about who it is.
CREATE TABLE public.reminders (
  address text PRIMARY KEY CHECK (length(address) <= 1000),
  times timestamptz[] NOT NULL,
  next_at timestamptz NOT NULL
);
CREATE INDEX reminders_next_at ON public.reminders (next_at);

-- Only the server can read or write these, so there are no policies on purpose.
ALTER TABLE public.reminder_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.reminder_key, public.reminders FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.reminder_key, public.reminders TO service_role;

-- Gives back the key. Keeps the new one only if there was none.
CREATE FUNCTION public.reminder_key(p_new jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF p_new IS NOT NULL THEN
    INSERT INTO public.reminder_key (key) VALUES (p_new) ON CONFLICT DO NOTHING;
  END IF;
  RETURN (SELECT one.key FROM public.reminder_key AS one);
END;
$$;

-- Saves when to wake a phone. p_was is an address it no longer has. No times means never.
CREATE FUNCTION public.save_reminder(p_address text, p_was text, p_times timestamptz[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  later timestamptz[] := ARRAY(
    SELECT DISTINCT t FROM unnest(p_times) AS t WHERE t > now() ORDER BY t
  );
BEGIN
  DELETE FROM public.reminders WHERE address = p_was;
  IF cardinality(later) = 0 THEN
    DELETE FROM public.reminders WHERE address = p_address;
    RETURN;
  END IF;
  INSERT INTO public.reminders (address, times, next_at) VALUES (p_address, later, later[1])
  ON CONFLICT (address) DO UPDATE SET times = excluded.times, next_at = excluded.next_at;
END;
$$;

-- Takes out what is due and gives back whom to wake. Two calls at once never get the same one.
-- Anything more than two hours late is skipped: nobody wants last night's reminder.
CREATE FUNCTION public.take_reminders(p_most integer) RETURNS SETOF text
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
  WITH due AS (
    SELECT one.address,
      ARRAY(SELECT t FROM unnest(one.times) AS t WHERE t > now() ORDER BY t) AS later,
      (SELECT max(t) FROM unnest(one.times) AS t WHERE t <= now()) AS latest
    FROM public.reminders AS one
    WHERE one.next_at <= now()
    ORDER BY one.next_at
    LIMIT p_most
    FOR UPDATE SKIP LOCKED
  ),
  ended AS (
    DELETE FROM public.reminders AS one USING due
    WHERE one.address = due.address AND cardinality(due.later) = 0
  ),
  kept AS (
    UPDATE public.reminders AS one SET times = due.later, next_at = due.later[1] FROM due
    WHERE one.address = due.address AND cardinality(due.later) > 0
  )
  SELECT due.address FROM due WHERE due.latest > now() - interval '2 hours';
$$;

-- Phones that turned it off or no longer have Memible.
CREATE FUNCTION public.forget_reminders(p_addresses text[]) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  DELETE FROM public.reminders WHERE address = ANY (p_addresses);
$$;

REVOKE EXECUTE ON FUNCTION public.reminder_key(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.save_reminder(text, text, timestamptz[])
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.take_reminders(integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.forget_reminders(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reminder_key(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.save_reminder(text, text, timestamptz[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.take_reminders(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.forget_reminders(text[]) TO service_role;