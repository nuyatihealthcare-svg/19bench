<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('auth_forgot', 5, 600);

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));

$pdo = get_pdo($cfg);
$stmt = $pdo->prepare('SELECT id, full_name FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

// Generic response prevents account enumeration
if ($user) {
  issue_email_otp($pdo, $cfg, $email, (string)$user['full_name'], 'reset');
}

json_response([
  'ok' => true,
  'email' => $email,
  'message' => 'If an account exists for ' . $email . ', a 6-digit password reset code has been sent. Check your inbox and spam folder.',
]);
