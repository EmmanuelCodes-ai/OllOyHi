-- ============================================================
-- XP Ranking System Migration
-- Run this in your Supabase SQL Editor (Dashboard > SQL Editor)
-- ============================================================


-- 1. Add XP column to profiles (replaces old 'points' for ranking)
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS xp int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user';

-- Copy existing points to xp for backward compatibility
UPDATE profiles SET xp = COALESCE(points, 0) WHERE xp = 0 AND points > 0;


-- 2. Create XP Config table (admin-configurable thresholds)
CREATE TABLE IF NOT EXISTS xp_config (
  rank_index   int NOT NULL,   -- 0=Novice, 1=Explorer, 2=Contributor, 3=Influencer, 4=Elite, 5=Legend, 6=Titan
  star_level   int NOT NULL,   -- 1..5
  xp_required  int NOT NULL,
  PRIMARY KEY (rank_index, star_level)
);

-- Enable RLS
ALTER TABLE xp_config ENABLE ROW LEVEL SECURITY;

-- Anyone can read config (needed for rank calculation)
CREATE POLICY "xp_config_read_all" ON xp_config
  FOR SELECT USING (true);

-- Only admins can update
CREATE POLICY "xp_config_admin_write" ON xp_config
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );


-- 3. Default XP thresholds (35 rows)
INSERT INTO xp_config (rank_index, star_level, xp_required) VALUES
  -- Novice (0)
  (0, 1, 0),    (0, 2, 50),   (0, 3, 100),  (0, 4, 150),  (0, 5, 200),
  -- Explorer (1)
  (1, 1, 250),  (1, 2, 350),  (1, 3, 450),  (1, 4, 550),  (1, 5, 650),
  -- Contributor (2)
  (2, 1, 750),  (2, 2, 900),  (2, 3, 1050), (2, 4, 1200), (2, 5, 1350),
  -- Influencer (3)
  (3, 1, 1500), (3, 2, 1750), (3, 3, 2000), (3, 4, 2250), (3, 5, 2500),
  -- Elite (4)
  (4, 1, 2750), (4, 2, 3250), (4, 3, 3750), (4, 4, 4250), (4, 5, 4750),
  -- Legend (5)
  (5, 1, 5250), (5, 2, 6250), (5, 3, 7250), (5, 4, 8250), (5, 5, 9250),
  -- Titan (6)
  (6, 1, 10000),(6, 2, 12000),(6, 3, 14000),(6, 4, 16000),(6, 5, 18000)
ON CONFLICT (rank_index, star_level) DO NOTHING;


-- 4. XP Events audit log
CREATE TABLE IF NOT EXISTS xp_events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  delta       int NOT NULL,        -- positive = gain, negative = loss
  reason      text NOT NULL,       -- 'post_created', 'like_received', etc.
  created_at  timestamptz DEFAULT now()
);

ALTER TABLE xp_events ENABLE ROW LEVEL SECURITY;

-- Users can only read their own history
CREATE POLICY "xp_events_read_own" ON xp_events
  FOR SELECT USING (auth.uid() = user_id);

-- Service role can insert (Award XP is done via RPC)
CREATE POLICY "xp_events_insert" ON xp_events
  FOR INSERT WITH CHECK (true);


-- 5. award_xp RPC function
-- Atomically updates XP (clamped to >= 0) and logs the event
CREATE OR REPLACE FUNCTION award_xp(
  _user_id uuid,
  _delta   int,
  _reason  text
)
RETURNS int   -- returns the new XP value
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  _current_xp int;
  _new_xp     int;
BEGIN
  -- Lock the row to prevent race conditions
  SELECT xp INTO _current_xp
    FROM profiles
    WHERE id = _user_id
    FOR UPDATE;

  -- Clamp to >= 0
  _new_xp := GREATEST(0, _current_xp + _delta);

  -- Update the profile
  UPDATE profiles SET xp = _new_xp WHERE id = _user_id;

  -- Log the event (only if XP actually changed)
  IF _new_xp <> _current_xp THEN
    INSERT INTO xp_events (user_id, delta, reason)
    VALUES (_user_id, _new_xp - _current_xp, _reason);
  END IF;

  RETURN _new_xp;
END;
$$;

-- Allow any authenticated user to call award_xp
GRANT EXECUTE ON FUNCTION award_xp(uuid, int, text) TO authenticated;


-- 6. Enable realtime on xp_events and profiles.xp changes
ALTER PUBLICATION supabase_realtime ADD TABLE xp_events;
