-- Skema Database Multi-Tenant AI Booking WhatsApp (Supabase / PostgreSQL)
-- Tempel dan jalankan seluruh isi file ini di SQL Editor Supabase.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tabel tenants: menyimpan konfigurasi tiap klien bisnis
CREATE TABLE IF NOT EXISTS tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL,
  wa_phone_number_id TEXT NOT NULL UNIQUE,
  wa_access_token TEXT NOT NULL,
  google_calendar_id TEXT NOT NULL,
  system_prompt TEXT NOT NULL DEFAULT 'Kamu adalah asisten reservasi yang ramah, sopan, dan membantu dalam bahasa Indonesia.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Tabel services: daftar layanan per tenant
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  price_idr INTEGER NOT NULL CHECK (price_idr >= 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_services_tenant_id ON services(tenant_id);

-- 3. Tabel bookings: jadwal reservasi pelanggan
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_phone TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  service_id UUID REFERENCES services(id) ON DELETE SET NULL,
  start_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'completed')),
  reminder_sent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bookings_tenant_start ON bookings(tenant_id, start_time);
CREATE INDEX IF NOT EXISTS idx_bookings_reminder ON bookings(status, reminder_sent, start_time);

-- 4. Tabel messages: riwayat chat (6-10 pesan terakhir untuk konteks AI)
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_history ON messages(tenant_id, customer_phone, created_at DESC);

-- Pastikan role Supabase memiliki akses ke tabel pada schema public
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE tenants, services, bookings, messages TO service_role;

-- ============================================================================
-- Data Dummy Uji Coba (1 Tenant + 2 Layanan)
-- Ganti wa_phone_number_id, wa_access_token, dan google_calendar_id
-- dengan kredensial tes milik Anda sebelum uji coba live.
-- ============================================================================
INSERT INTO tenants (
  id,
  business_name,
  wa_phone_number_id,
  wa_access_token,
  google_calendar_id,
  system_prompt
) VALUES (
  '00000000-0000-0000-0000-000000000001',
  'Klinik Gigi Senyum Sehat (Demo)',
  'REPLACE_WITH_TEST_PHONE_NUMBER_ID',
  'REPLACE_WITH_META_ACCESS_TOKEN',
  'primary',
  'Kamu adalah asisten reservasi Klinik Gigi Senyum Sehat. Gunakan bahasa Indonesia yang santai namun sopan. Jam buka: Senin-Sabtu 09:00-17:00 WIB. Selalu cek slot kosong sebelum mengonfirmasi jadwal.'
) ON CONFLICT (id) DO NOTHING;

INSERT INTO services (
  id,
  tenant_id,
  name,
  duration_minutes,
  price_idr,
  description
) VALUES
  (
    '00000000-0000-0000-0000-000000000101',
    '00000000-0000-0000-0000-000000000001',
    'Scaling Gigi',
    45,
    250000,
    'Pembersihan karang gigi menyeluruh atas dan bawah.'
  ),
  (
    '00000000-0000-0000-0000-000000000102',
    '00000000-0000-0000-0000-000000000001',
    'Konsultasi & Pemeriksaan Umum',
    30,
    100000,
    'Pemeriksaan kondisi gigi dan konsultasi perawatan.'
  )
ON CONFLICT (id) DO NOTHING;
