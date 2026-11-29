-- Faith Food Industries — Hajj Catering Operations Schema & Realtime Setup

CREATE TABLE IF NOT EXISTS public.faith_food_state (
  id TEXT PRIMARY KEY DEFAULT 'global',
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.emergency_alerts (
  id TEXT PRIMARY KEY,
  building_no INTEGER NOT NULL,
  requester_staff_id TEXT,
  requester_building INTEGER,
  day_of_week TEXT,
  meal_type TEXT NOT NULL,
  item_name TEXT NOT NULL,
  shortage_qty NUMERIC NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'pcs',
  plates_count INTEGER,
  items JSONB,
  remaining_qty NUMERIC NOT NULL DEFAULT 0,
  urgency TEXT NOT NULL DEFAULT 'Critical',
  status TEXT NOT NULL DEFAULT 'Unclaimed',
  triggered_by TEXT,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_by_building INTEGER,
  claimed_by_staff TEXT,
  claimed_qty NUMERIC,
  eta_minutes INTEGER,
  assigned_staff_id TEXT,
  assigned_staff_name TEXT
);

CREATE TABLE IF NOT EXISTS public.hajji_reviews (
  id TEXT PRIMARY KEY,
  cover_id TEXT NOT NULL,
  building_no INTEGER NOT NULL,
  person_name TEXT NOT NULL,
  person_index INTEGER NOT NULL DEFAULT 1,
  total_persons_in_cover INTEGER NOT NULL DEFAULT 1,
  grade TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'en',
  supervisor_code TEXT,
  meal_type TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  phone TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  assignment TEXT,
  assigned_building INTEGER,
  status TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  map_x NUMERIC,
  map_y NUMERIC,
  battery_pct INTEGER DEFAULT 100,
  last_seen TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.faith_food_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hajji_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_locations ENABLE ROW LEVEL SECURITY;

-- Permissive Policies for Admin, Staff & Public QR Reviews
DROP POLICY IF EXISTS "faith_food_state_all" ON public.faith_food_state;
CREATE POLICY "faith_food_state_all" ON public.faith_food_state
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "emergency_alerts_all" ON public.emergency_alerts;
CREATE POLICY "emergency_alerts_all" ON public.emergency_alerts
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "hajji_reviews_all" ON public.hajji_reviews;
CREATE POLICY "hajji_reviews_all" ON public.hajji_reviews
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "staff_locations_all" ON public.staff_locations;
CREATE POLICY "staff_locations_all" ON public.staff_locations
  FOR ALL USING (true) WITH CHECK (true);

-- Add all 4 tables to supabase_realtime publication safely
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.faith_food_state;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.emergency_alerts;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.hajji_reviews;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.staff_locations;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
