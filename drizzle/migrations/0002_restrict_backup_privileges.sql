REVOKE ALL ON public.backups FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.backups TO authenticated;