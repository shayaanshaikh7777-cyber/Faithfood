-- Add battery_level, accuracy_meters, and is_active to staff_locations for Module 5
ALTER TABLE public.staff_locations
  ADD COLUMN IF NOT EXISTS battery_level INTEGER DEFAULT 100,
  ADD COLUMN IF NOT EXISTS accuracy_meters DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
