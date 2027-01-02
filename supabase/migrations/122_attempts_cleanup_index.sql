-- take_attempt() clears out day-old rows on every call. More routes now count their limits there, so that
-- clean-up gets an index and no longer reads the whole table each time. Nothing else changes.
create index if not exists attempts_resets_at_idx on public.attempts (resets_at);
