<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('auth_resend', 5, 600);

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));

$pdo = get_pdo($cfg);
$stmt = $pdo->prepare('SELECT id, full_name, email_verified FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user) {
  json_response(['ok' => false, 'error' => 'No pending account found for this email. Please register first.'], 404);
}
if ((int)$user['email_verified'] === 1) {
  json_response(['ok' => true, 'alreadyVerified' => true, 'message' => 'Your email is already verified. Please sign in.']);
}

$sent = issue_email_otp($pdo, $cfg, $email, (string)$user['full_name']);
if (!$sent) {
  json_response(['ok' => false, 'error' => 'Could not send email right now. Please try again shortly.'], 500);
}

json_response([
  'ok' => true,
  'message' => 'A fresh 6-digit verification code has been sent to ' . $email . '.',
]);
