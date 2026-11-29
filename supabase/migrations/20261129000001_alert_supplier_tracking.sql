-- Add supplier contact & live delivery countdown tracking columns to emergency_alerts
ALTER TABLE public.emergency_alerts
  ADD COLUMN IF NOT EXISTS claimed_by_phone TEXT,
  ADD COLUMN IF NOT EXISTS claimed_by_role TEXT,
  ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;
