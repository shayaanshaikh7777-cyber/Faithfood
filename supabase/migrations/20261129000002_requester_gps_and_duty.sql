-- Add requester live GPS coordinates to emergency_alerts
ALTER TABLE public.emergency_alerts
  ADD COLUMN IF NOT EXISTS requester_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS requester_lng DOUBLE PRECISION;
