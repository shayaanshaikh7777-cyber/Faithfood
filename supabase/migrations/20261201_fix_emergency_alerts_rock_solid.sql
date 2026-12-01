-- Rock-solid idempotent migration for emergency_alerts:
-- 1) Ensure all canonical columns exist
ALTER TABLE public.emergency_alerts
  ADD COLUMN IF NOT EXISTS requester_staff_id TEXT,
  ADD COLUMN IF NOT EXISTS requester_name TEXT,
  ADD COLUMN IF NOT EXISTS requester_phone TEXT,
  ADD COLUMN IF NOT EXISTS requester_building INTEGER,
  ADD COLUMN IF NOT EXISTS requester_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS requester_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS day_name TEXT,
  ADD COLUMN IF NOT EXISTS meal_type TEXT DEFAULT 'Lunch',
  ADD COLUMN IF NOT EXISTS item_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS total_quantity INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS unit TEXT DEFAULT 'pcs',
  ADD COLUMN IF NOT EXISTS claimed_quantity INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claims JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS voice_note_data TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'UNCLAIMED',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

-- 2) Drop strict NOT NULL constraints on legacy/optional columns so inserts never fail with 23502
DO $$
DECLARE
  col TEXT;
BEGIN
  FOREACH col IN ARRAY ARRAY[
    'building_no', 'shortage_qty', 'remaining_qty', 'urgency', 'triggered_by',
    'building', 'item', 'quantity', 'priority', 'meal_type', 'item_name', 'unit', 'status'
  ]
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'emergency_alerts'
        AND column_name = col
        AND is_nullable = 'NO'
    ) THEN
      EXECUTE format('ALTER TABLE public.emergency_alerts ALTER COLUMN %I DROP NOT NULL', col);
    END IF;
  END LOOP;
END $$;

-- 3) Ensure RLS is enabled with permissive policy for Staff/Admin/Public operations
ALTER TABLE public.emergency_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "emergency_alerts_all" ON public.emergency_alerts;
CREATE POLICY "emergency_alerts_all" ON public.emergency_alerts
  FOR ALL USING (true) WITH CHECK (true);

-- 4) Ensure full replica identity and Realtime publication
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
