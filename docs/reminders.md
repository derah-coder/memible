# Reminders

The daily reminder on someone's phone. What it says never leaves the phone. The database only knows
an address to wake it at, given out by the phone's own browser, and the times to do that. It isn't
connected to a person, an email or a verse.

- `src/lib/reminder.ts` decides on which days there is one and what it says.
- `src/lib/push.ts` asks the phone for its address and leaves the notes for `public/sw.js`, which
  shows the right one when it is woken.
- `/reminders` saves the times, and `/remind` wakes every phone that is due.
- The timer below runs every quarter of an hour. It calls `/remind` only when someone is due.

It needs one thing that is set up in Lovable, not here: the migration below. Run it exactly as it
is. It is a timer in the database and not a workflow, because a workflow starts at any minute within
the hour and these have to come on time. No secrets are needed. The server makes the key it signs
with by itself, and keeps it in `reminder_key`. If that row is ever lost, every phone gets a new
address the next time the app is opened.

## Migration

```sql
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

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

-- Every quarter of an hour. Each call wakes 20 phones, and with nobody due there is no call.
SELECT cron.schedule(
  'memible-reminders',
  '*/15 * * * *',
  $$
    SELECT net.http_post(
      url := 'https://memible.lovable.app/remind',
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    )
    FROM generate_series(1, (
      SELECT least(50, ceil(count(*) / 20.0))::integer
      FROM public.reminders WHERE next_at <= now()
    ));
  $$
);
```
