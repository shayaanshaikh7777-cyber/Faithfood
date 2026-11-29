-- Upgrade Module 2: Partial Claims ("Mil-Baant Kar Dena"), 5s Voice Notes, and 2-Way Handover
ALTER TABLE public.emergency_alerts
  ADD COLUMN IF NOT EXISTS requester_name TEXT,
  ADD COLUMN IF NOT EXISTS day_name TEXT,
  ADD COLUMN IF NOT EXISTS total_quantity INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claimed_quantity INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claims JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS voice_note_data TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Backfill existing rows safely
UPDATE public.emergency_alerts
SET
  total_quantity = COALESCE(NULLIF(total_quantity, 0), shortage_qty::INTEGER, 0),
  claimed_quantity = COALESCE(claimed_quantity, COALESCE(claimed_qty::INTEGER, 0)),
  claims = COALESCE(claims, '[]'::jsonb),
  day_name = COALESCE(day_name, day_of_week),
  created_at = COALESCE(created_at, triggered_at, NOW());

-- Ensure emergency_alerts is in supabase_realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.emergency_alerts;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
