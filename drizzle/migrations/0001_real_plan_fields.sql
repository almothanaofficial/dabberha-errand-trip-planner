ALTER TABLE public.trips
  ADD COLUMN plan jsonb,
  ADD COLUMN return_min integer NOT NULL DEFAULT 0,
  ADD COLUMN saved_min integer NOT NULL DEFAULT 0,
  ADD COLUMN saved_sar numeric NOT NULL DEFAULT 0;
ALTER TABLE public.trip_stops
  ADD COLUMN covers text[] NOT NULL DEFAULT '{}',
  ADD COLUMN rating numeric,
  ADD COLUMN drive_km numeric NOT NULL DEFAULT 0,
  ADD COLUMN note text;
ALTER TABLE public.trip_items
  ADD COLUMN brand text,
  ADD COLUMN max_price numeric,
  ADD COLUMN place_hint text;