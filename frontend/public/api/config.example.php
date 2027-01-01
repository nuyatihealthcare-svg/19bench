<?php
// Copy this file to config.php on Hostinger (/public_html/api/config.php).
// NEVER commit config.php with real secrets to GitHub!

return [
  'db_host' => 'localhost',
  'db_name' => 'uXXXXXXX_19bench',
  'db_user' => 'uXXXXXXX_admin',
  'db_pass' => 'CHANGE_ME_STRONG_PASSWORD',

  // Razorpay API keys (Dashboard -> Settings -> API Keys)
  'razorpay_key_id' => 'rzp_live_XXXXXXXXXXXXXX',
  'razorpay_key_secret' => 'XXXXXXXXXXXXXXXXXXXXXXXX',

  // Allowed origin for CORS
  'allowed_origin' => 'https://19bench.com',

  // 48-hour free trial duration in seconds
  'trial_seconds' => 48 * 3600,

  // Server-authoritative pass catalog (NEVER trust client prices!)
  // Subunits: INR in paise (₹99 = 9900), USD in cents ($5 = 500)
  'plans' => [
    'pass_7d' => [
      'label' => '7-Day Sprint Pass',
      'days' => 7,
      'INR' => 9900,
      'USD' => 500,
    ],
    'pass_30d' => [
      'label' => '30-Day Monthly Pass',
      'days' => 30,
      'INR' => 24900,
      'USD' => 1500,
    ],
    'pass_90d' => [
      'label' => '90-Day Semester Pass',
      'days' => 90,
      'INR' => 59900,
      'USD' => 3500,
    ],
    'pass_365d' => [
      'label' => '365-Day Annual Pass',
      'days' => 365,
      'INR' => 149900,
      'USD' => 9900,
    ],
  ],
];
