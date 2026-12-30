export const SUPABASE_POSTGRES_SCHEMA_SQL = `-- ============================================================================
-- ACADMETRIX: SINGLE-COLLEGE B.TECH ADMISSION & ANALYTICS PLATFORM
-- Complete Supabase PostgreSQL Migration, Triggers, Views & RLS Policies
-- ============================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Custom Enumerated Types
DO $$ BEGIN
  CREATE TYPE department_code AS ENUM ('CSE', 'CSDS', 'CSBS', 'CE', 'MECH', 'EC', 'EEE');
  CREATE TYPE portal_id AS ENUM ('ADMISSION', 'CSE', 'CSDS', 'CSBS', 'CE', 'MECH', 'EC', 'EEE', 'DASHBOARD');
  CREATE TYPE list_type AS ENUM ('REGULAR', 'WL', 'KEAM_NOT_QUALIFIED', 'REFUNDED');
  CREATE TYPE waitlist_status AS ENUM ('PENDING', 'Confirmed', 'Refunded');
  CREATE TYPE keam_status AS ENUM ('PENDING', 'QUALIFIED', 'NOT_QUALIFIED');
  CREATE TYPE refund_source AS ENUM ('WL', 'KEAM_NOT_QUALIFIED');
  CREATE TYPE admission_category AS ENUM ('Merit', 'Management', 'NRI');
  CREATE TYPE board_type AS ENUM ('CBSE', 'State', 'ICSE', 'Other');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 3. Single-College Settings Singleton Table (id strictly locked to 1)
CREATE TABLE IF NOT EXISTS public.college_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  college_name TEXT NOT NULL,
  college_code TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  active_session_year TEXT NOT NULL DEFAULT '2026-27',
  is_setup_locked BOOLEAN NOT NULL DEFAULT FALSE,
  setup_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Encrypted Portal Credentials Table (All 9 Admin Portals — Single College)
-- Both usernames and passwords are stored as salted bcrypt hashes via pgcrypto.
CREATE TABLE IF NOT EXISTS public.portal_credentials (
  portal portal_id PRIMARY KEY,
  username_hash TEXT NOT NULL, -- crypt(lower(trim(username)), gen_salt('bf', 12))
  username_mask TEXT NOT NULL, -- e.g. 'ad***in' (no plaintext username stored)
  password_hash TEXT NOT NULL, -- crypt(password, gen_salt('bf', 12))
  last_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Student Records Table (Auto-Synced between ADMISSION & All 7 Branches)
CREATE TABLE IF NOT EXISTS public.student_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_year TEXT NOT NULL DEFAULT '2026-27',
  department department_code NOT NULL,
  list_type list_type NOT NULL DEFAULT 'REGULAR',
  -- Auto-synced fields owned by ADMISSION
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  category admission_category NOT NULL DEFAULT 'Merit',
  -- Waitlist & KEAM Lifecycle Columns
  waitlist_status waitlist_status,
  was_confirmed_from_wl BOOLEAN NOT NULL DEFAULT FALSE,
  keam_status keam_status NOT NULL DEFAULT 'PENDING',
  is_nri_from_keam BOOLEAN NOT NULL DEFAULT FALSE,
  refund_source refund_source,
  status_updated_at TIMESTAMPTZ,
  status_updated_by portal_id,
  -- Department-Editable Academic Fields (NULL/empty until entered by dept admin)
  whatsapp_no TEXT NOT NULL DEFAULT '',
  board board_type,
  physics_marks NUMERIC(5,2) CHECK (physics_marks IS NULL OR (physics_marks >= 0 AND physics_marks <= 100)),
  chemistry_marks NUMERIC(5,2) CHECK (chemistry_marks IS NULL OR (chemistry_marks >= 0 AND chemistry_marks <= 100)),
  maths_marks NUMERIC(5,2) CHECK (maths_marks IS NULL OR (maths_marks >= 0 AND maths_marks <= 100)),
  total_marks NUMERIC(6,2),
  is_total_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  plus_two_percent NUMERIC(5,2) CHECK (plus_two_percent IS NULL OR (plus_two_percent >= 0 AND plus_two_percent <= 100)),
  keam_score NUMERIC(6,2),
  keam_rank INTEGER CHECK (keam_rank IS NULL OR keam_rank >= 1),
  remarks TEXT NOT NULL DEFAULT '',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Archived Sessions Table (Read-Only Historical Snapshots)
CREATE TABLE IF NOT EXISTS public.archived_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_year TEXT NOT NULL,
  archived_by portal_id NOT NULL DEFAULT 'DASHBOARD',
  notes TEXT NOT NULL DEFAULT '',
  student_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Internal Administrative Communication Channel (Supabase Realtime + Strict Isolation)
CREATE TABLE IF NOT EXISTS public.admin_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  thread_key TEXT NOT NULL, -- Sorted pair e.g. 'ADMISSION::CSE', 'DASHBOARD::EC', or 'BROADCAST::ALL'
  sender_portal portal_id NOT NULL,
  recipient_portal TEXT NOT NULL, -- 'ALL', 'ADMISSION', 'CSE', 'CSDS', 'CSBS', 'CE', 'MECH', 'EC', 'EEE', 'DASHBOARD'
  is_broadcast BOOLEAN NOT NULL DEFAULT FALSE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'Normal',
  read_by TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7b. Bulk Excel/CSV Import Audit Log Table
CREATE TABLE IF NOT EXISTS public.bulk_import_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_year TEXT NOT NULL,
  uploaded_by portal_id NOT NULL DEFAULT 'ADMISSION',
  file_name TEXT NOT NULL,
  total_rows INTEGER NOT NULL,
  imported_count INTEGER NOT NULL,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  invalid_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_students_dept_list
  ON public.student_records (session_year, department, list_type);
CREATE INDEX IF NOT EXISTS idx_students_category
  ON public.student_records (category);
CREATE INDEX IF NOT EXISTS idx_students_lifecycle
  ON public.student_records (waitlist_status, keam_status, is_nri_from_keam, was_confirmed_from_wl);
CREATE INDEX IF NOT EXISTS idx_students_keam_rank
  ON public.student_records (department, keam_rank ASC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_messages_thread_created
  ON public.admin_messages (thread_key, created_at ASC);

-- 9. Auto-Calculate PCM Total Marks Trigger (remains NULL when all 3 are vacant)
CREATE OR REPLACE FUNCTION public.trg_compute_pcm_total()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT NEW.is_total_manual_override THEN
    IF NEW.physics_marks IS NULL AND NEW.chemistry_marks IS NULL AND NEW.maths_marks IS NULL THEN
      NEW.total_marks := NULL;
    ELSE
      NEW.total_marks := COALESCE(NEW.physics_marks, 0)
                       + COALESCE(NEW.chemistry_marks, 0)
                       + COALESCE(NEW.maths_marks, 0);
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS before_student_upsert_pcm ON public.student_records;
CREATE TRIGGER before_student_upsert_pcm
  BEFORE INSERT OR UPDATE ON public.student_records
  FOR EACH ROW EXECUTE FUNCTION public.trg_compute_pcm_total();

-- 10. Automated Role & Lifecycle Guard Trigger
-- Strictly enforces:
--   * Only ADMISSION can change waitlist_status or resolve KEAM_NOT_QUALIFIED students
--   * Department admins can only toggle keam_status on their own department's REGULAR list
CREATE OR REPLACE FUNCTION public.current_portal_claim()
RETURNS TEXT AS $$
  SELECT COALESCE(current_setting('request.jwt.claims', true)::jsonb ->> 'portal', '');
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION public.trg_enforce_lifecycle_transitions()
RETURNS TRIGGER AS $$
DECLARE
  v_portal TEXT := public.current_portal_claim();
BEGIN
  -- Guard 1: Waitlist Status changes (ADMISSION only)
  IF NEW.waitlist_status IS DISTINCT FROM OLD.waitlist_status THEN
    IF v_portal <> 'ADMISSION' THEN
      RAISE EXCEPTION 'Forbidden: Only ADMISSION portal can update waitlist_status.';
    END IF;

    IF OLD.list_type = 'WL' AND NEW.waitlist_status = 'Confirmed' THEN
      NEW.list_type := 'REGULAR';
      NEW.was_confirmed_from_wl := TRUE;
      NEW.refund_source := NULL;
      NEW.status_updated_at := NOW();
      NEW.status_updated_by := 'ADMISSION';
    ELSIF OLD.list_type = 'WL' AND NEW.waitlist_status = 'Refunded' THEN
      NEW.list_type := 'REFUNDED';
      NEW.refund_source := 'WL';
      NEW.status_updated_at := NOW();
      NEW.status_updated_by := 'ADMISSION';
    END IF;
  END IF;

  -- Guard 2: KEAM Not Qualified resolution (ADMISSION only -> NRI or Refunded)
  IF OLD.list_type = 'KEAM_NOT_QUALIFIED' AND NEW.list_type <> 'KEAM_NOT_QUALIFIED' THEN
    IF v_portal <> 'ADMISSION' THEN
      RAISE EXCEPTION 'Forbidden: Only ADMISSION portal can resolve KEAM Not Qualified students.';
    END IF;

    IF NEW.list_type = 'REGULAR' AND NEW.category = 'NRI' THEN
      NEW.is_nri_from_keam := TRUE;
      NEW.status_updated_at := NOW();
      NEW.status_updated_by := 'ADMISSION';
    ELSIF NEW.list_type = 'REFUNDED' THEN
      NEW.waitlist_status := 'Refunded';
      NEW.refund_source := 'KEAM_NOT_QUALIFIED';
      NEW.status_updated_at := NOW();
      NEW.status_updated_by := 'ADMISSION';
    ELSE
      RAISE EXCEPTION 'Invalid KEAM Not Qualified resolution: Only Send to NRI or Refunded are permitted.';
    END IF;
  END IF;

  -- Guard 3: Department KEAM Qualification Toggle (Department admin only on own Regular list)
  IF OLD.list_type = 'REGULAR' AND NEW.keam_status = 'NOT_QUALIFIED' AND OLD.keam_status <> 'NOT_QUALIFIED' THEN
    IF v_portal <> OLD.department::TEXT THEN
      RAISE EXCEPTION 'Forbidden: Only % Admin can mark KEAM Not Qualified for this branch.', OLD.department;
    END IF;
    NEW.list_type := 'KEAM_NOT_QUALIFIED';
    NEW.status_updated_at := NOW();
    NEW.status_updated_by := OLD.department::TEXT::portal_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS before_student_lifecycle_guard ON public.student_records;
CREATE TRIGGER before_student_lifecycle_guard
  BEFORE UPDATE ON public.student_records
  FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_lifecycle_transitions();

-- 11. Row-Level Security (RLS) Policies
ALTER TABLE public.college_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portal_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.archived_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_messages ENABLE ROW LEVEL SECURITY;

-- College settings readable by authenticated portals; mutable only by DASHBOARD after lock
CREATE POLICY "Authenticated portals read college_settings"
  ON public.college_settings FOR SELECT
  USING (public.current_portal_claim() <> '');

-- Credentials table is locked from direct client access; use SECURITY DEFINER RPCs only
CREATE POLICY "Block direct client reads on portal_credentials"
  ON public.portal_credentials FOR ALL
  USING (FALSE)
  WITH CHECK (FALSE);

-- Student records read access across authenticated portals
CREATE POLICY "All authenticated portals read student_records"
  ON public.student_records FOR SELECT
  USING (public.current_portal_claim() IN ('ADMISSION','DASHBOARD','CSE','CSDS','CSBS','CE','MECH','EC','EEE'));

-- Only ADMISSION can insert/delete student records
CREATE POLICY "ADMISSION inserts student_records"
  ON public.student_records FOR INSERT
  WITH CHECK (public.current_portal_claim() = 'ADMISSION');

CREATE POLICY "ADMISSION deletes student_records"
  ON public.student_records FOR DELETE
  USING (public.current_portal_claim() = 'ADMISSION');

-- ADMISSION updates any student (waitlist status, KEAM NQ resolution, basic info);
-- Each Department Admin updates strictly its own branch records (academic fields + KEAM toggle)
CREATE POLICY "ADMISSION or owning department updates student_records"
  ON public.student_records FOR UPDATE
  USING (
    public.current_portal_claim() = 'ADMISSION'
    OR public.current_portal_claim() = department::TEXT
  )
  WITH CHECK (
    public.current_portal_claim() = 'ADMISSION'
    OR public.current_portal_claim() = department::TEXT
  );

ALTER TABLE public.bulk_import_logs ENABLE ROW LEVEL SECURITY;

-- Archived sessions
CREATE POLICY "Authenticated portals read archives"
  ON public.archived_sessions FOR SELECT
  USING (public.current_portal_claim() <> '');

CREATE POLICY "DASHBOARD creates archives"
  ON public.archived_sessions FOR INSERT
  WITH CHECK (public.current_portal_claim() = 'DASHBOARD');

-- Bulk import audit logs (ADMISSION inserts, ADMISSION & DASHBOARD read)
CREATE POLICY "ADMISSION and DASHBOARD read bulk_import_logs"
  ON public.bulk_import_logs FOR SELECT
  USING (public.current_portal_claim() IN ('ADMISSION', 'DASHBOARD'));

CREATE POLICY "ADMISSION inserts bulk_import_logs"
  ON public.bulk_import_logs FOR INSERT
  WITH CHECK (public.current_portal_claim() = 'ADMISSION');

-- Strict Role-Isolated Private Messaging Channel RLS Policies:
-- * Department admins see ONLY their own threads with ADMISSION or DASHBOARD + DASHBOARD broadcasts.
-- * ADMISSION sees its threads with all 7 departments + DASHBOARD + DASHBOARD broadcasts.
-- * DASHBOARD sees its threads with all 8 admins + broadcasts.
CREATE POLICY "Role-isolated SELECT on admin_messages"
  ON public.admin_messages FOR SELECT
  USING (
    sender_portal::TEXT = public.current_portal_claim()
    OR recipient_portal = public.current_portal_claim()
    OR (is_broadcast = TRUE AND recipient_portal = 'ALL' AND sender_portal = 'DASHBOARD')
  );

CREATE POLICY "Role-matrix INSERT on admin_messages"
  ON public.admin_messages FOR INSERT
  WITH CHECK (
    sender_portal::TEXT = public.current_portal_claim()
    AND (
      -- Only DASHBOARD can broadcast to ALL
      (is_broadcast = TRUE AND recipient_portal = 'ALL' AND public.current_portal_claim() = 'DASHBOARD')
      OR (
        is_broadcast = FALSE
        AND recipient_portal <> sender_portal::TEXT
        AND (
          public.current_portal_claim() = 'DASHBOARD'
          OR public.current_portal_claim() = 'ADMISSION'
          OR recipient_portal IN ('ADMISSION', 'DASHBOARD')
        )
      )
    )
  );

CREATE POLICY "Recipients update read_by on admin_messages"
  ON public.admin_messages FOR UPDATE
  USING (
    recipient_portal = public.current_portal_claim()
    OR (is_broadcast = TRUE AND recipient_portal = 'ALL' AND sender_portal = 'DASHBOARD')
  )
  WITH CHECK (
    recipient_portal = public.current_portal_claim()
    OR (is_broadcast = TRUE AND recipient_portal = 'ALL' AND sender_portal = 'DASHBOARD')
  );

-- 12. One-Time Centralized Setup RPC (Locks Permanently Once Initialized)
CREATE OR REPLACE FUNCTION public.initialize_single_college_setup(
  p_college_name TEXT,
  p_college_code TEXT,
  p_city TEXT,
  p_session_year TEXT,
  p_credentials JSONB -- Array of { portal, username, password, username_mask }
) RETURNS BOOLEAN AS $$
DECLARE
  v_locked BOOLEAN;
  v_item JSONB;
BEGIN
  SELECT is_setup_locked INTO v_locked FROM public.college_settings WHERE id = 1 FOR UPDATE;
  IF COALESCE(v_locked, FALSE) THEN
    RAISE EXCEPTION 'Setup page is permanently locked. All admin portals are already initialized.';
  END IF;

  INSERT INTO public.college_settings (id, college_name, college_code, city, active_session_year, is_setup_locked, setup_completed_at)
  VALUES (1, trim(p_college_name), upper(trim(p_college_code)), trim(p_city), trim(p_session_year), TRUE, NOW())
  ON CONFLICT (id) DO UPDATE SET
    college_name = EXCLUDED.college_name,
    college_code = EXCLUDED.college_code,
    city = EXCLUDED.city,
    active_session_year = EXCLUDED.active_session_year,
    is_setup_locked = TRUE,
    setup_completed_at = NOW();

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_credentials) LOOP
    INSERT INTO public.portal_credentials (portal, username_hash, username_mask, password_hash, last_changed_at)
    VALUES (
      (v_item ->> 'portal')::portal_id,
      crypt(lower(trim(v_item ->> 'username')), gen_salt('bf', 12)),
      v_item ->> 'username_mask',
      crypt(v_item ->> 'password', gen_salt('bf', 12)),
      NOW()
    )
    ON CONFLICT (portal) DO NOTHING;
  END LOOP;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 13. Secure Login Verification RPC (Compares Salted bcrypt Hashes Server-Side)
CREATE OR REPLACE FUNCTION public.verify_portal_login(
  p_portal portal_id,
  p_username TEXT,
  p_password TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_cred RECORD;
BEGIN
  SELECT username_hash, password_hash INTO v_cred
  FROM public.portal_credentials
  WHERE portal = p_portal;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  RETURN v_cred.username_hash = crypt(lower(trim(p_username)), v_cred.username_hash)
     AND v_cred.password_hash = crypt(p_password, v_cred.password_hash);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 14. Secure Password Change RPC (Strictly Verifies Previous Password)
CREATE OR REPLACE FUNCTION public.change_portal_password(
  p_portal portal_id,
  p_old_password TEXT,
  p_new_password TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_stored_hash TEXT;
BEGIN
  IF length(trim(p_new_password)) < 8 THEN
    RAISE EXCEPTION 'New password must be at least 8 characters long.';
  END IF;

  SELECT password_hash INTO v_stored_hash
  FROM public.portal_credentials
  WHERE portal = p_portal;

  IF v_stored_hash IS NULL OR v_stored_hash <> crypt(p_old_password, v_stored_hash) THEN
    RAISE EXCEPTION 'Previous password verification failed.';
  END IF;

  IF p_old_password = p_new_password THEN
    RAISE EXCEPTION 'New password must differ from the previous password.';
  END IF;

  UPDATE public.portal_credentials
  SET password_hash = crypt(p_new_password, gen_salt('bf', 12)),
      last_changed_at = NOW()
  WHERE portal = p_portal;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 15. Analytics Views for Dashboard & Department Lifecycle Breakdown
CREATE OR REPLACE VIEW public.v_department_lifecycle_breakdown AS
SELECT
  department,
  COUNT(*) FILTER (WHERE list_type = 'REGULAR') AS regular_count,
  COUNT(*) FILTER (WHERE list_type = 'WL') AS waiting_list_count,
  COUNT(*) FILTER (WHERE was_confirmed_from_wl AND list_type = 'REGULAR') AS confirmed_from_wl_count,
  COUNT(*) FILTER (WHERE list_type = 'REFUNDED') AS refunded_count,
  COUNT(*) FILTER (WHERE list_type = 'KEAM_NOT_QUALIFIED') AS keam_not_qualified_count,
  COUNT(*) FILTER (WHERE is_nri_from_keam AND list_type = 'REGULAR') AS nri_from_keam_count
FROM public.student_records
WHERE is_archived = FALSE
GROUP BY department;

-- 16. Enable Supabase Realtime for Instant Live Sync
ALTER PUBLICATION supabase_realtime ADD TABLE public.student_records;
ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_messages;
`;
