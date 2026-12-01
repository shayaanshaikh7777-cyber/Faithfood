-- Add requester_phone and ensure full realtime replica identity on emergency_alerts
ALTER TABLE public.emergency_alerts
  ADD COLUMN IF NOT EXISTS requester_phone TEXT,
  ADD COLUMN IF NOT EXISTS requester_staff_id TEXT,
  ADD COLUMN IF NOT EXISTS requester_name TEXT,
  ADD COLUMN IF NOT EXISTS requester_building INTEGER,
  ADD COLUMN IF NOT EXISTS requester_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS requester_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS day_name TEXT,
  ADD COLUMN IF NOT EXISTS total_quantity INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claimed_quantity INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claims JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS voice_note_data TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

ALTER TABLE public.emergency_alerts REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.emergency_alerts;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
