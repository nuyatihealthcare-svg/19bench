-- 19Bench Hostinger MySQL Schema for 48-Hour Trial & Prepaid Razorpay Passes
-- Import this once via Hostinger hPanel -> Databases -> phpMyAdmin.

CREATE TABLE IF NOT EXISTS user_passes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  trial_started_at DATETIME NOT NULL,
  pass_plan_code VARCHAR(40) NOT NULL DEFAULT 'trial_48h',
  pass_expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_expires (pass_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  plan_code VARCHAR(40) NOT NULL,
  currency CHAR(3) NOT NULL,
  amount_subunits INT UNSIGNED NOT NULL,
  days_granted INT UNSIGNED NOT NULL,
  razorpay_order_id VARCHAR(80) NOT NULL UNIQUE,
  razorpay_payment_id VARCHAR(80) DEFAULT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'created',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at DATETIME DEFAULT NULL,
  INDEX idx_email (email),
  INDEX idx_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
