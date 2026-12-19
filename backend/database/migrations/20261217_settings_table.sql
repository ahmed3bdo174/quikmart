-- Add settings table for store configuration (shipping fees, COD fees, etc.)
CREATE TABLE IF NOT EXISTS settings (
  key VARCHAR(100) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- Seed default settings
INSERT INTO settings (key, value) VALUES
  ('shipping_fee', '50'),
  ('free_shipping_threshold', '500'),
  ('cod_fee', '0')
ON CONFLICT (key) DO NOTHING;
