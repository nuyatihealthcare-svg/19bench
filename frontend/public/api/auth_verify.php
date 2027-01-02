<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('auth_verify', 15, 600);

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));
$code = preg_replace('/\D+/', '', (string)($body['code'] ?? ''));

if (strlen($code) !== 6) {
  json_response(['ok' => false, 'error' => 'Please enter the 6-digit verification code.'], 400);
}

$pdo = get_pdo($cfg);
$stmt = $pdo->prepare(
  'SELECT id, otp_hash, expires_at, attempts FROM email_otps WHERE email = ? AND consumed = 0 ORDER BY id DESC LIMIT 1'
);
$stmt->execute([$email]);
$otp = $stmt->fetch();

if (!$otp) {
  json_response(['ok' => false, 'error' => 'No active verification code found. Please click Resend Code.'], 400);
}

$now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
$exp = new DateTimeImmutable($otp['expires_at'], new DateTimeZone('UTC'));
if ($exp->getTimestamp() < $now->getTimestamp()) {
  $pdo->prepare('UPDATE email_otps SET consumed = 1 WHERE id = ?')->execute([(int)$otp['id']]);
  json_response(['ok' => false, 'error' => 'Verification code expired. Please click Resend Code.'], 400);
}

if ((int)$otp['attempts'] >= 5) {
  $pdo->prepare('UPDATE email_otps SET consumed = 1 WHERE id = ?')->execute([(int)$otp['id']]);
  json_response(['ok' => false, 'error' => 'Too many incorrect attempts. Please request a new code.'], 429);
}

$submittedHash = hash('sha256', $code);
if (!hash_equals((string)$otp['otp_hash'], $submittedHash)) {
  $pdo->prepare('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?')->execute([(int)$otp['id']]);
  $left = max(0, 4 - (int)$otp['attempts']);
  json_response(['ok' => false, 'error' => "Invalid verification code. {$left} attempt(s) remaining."], 400);
}

// Mark OTP consumed & verify user email
$pdo->prepare('UPDATE email_otps SET consumed = 1 WHERE id = ?')->execute([(int)$otp['id']]);
$pdo->prepare('UPDATE users SET email_verified = 1, verified_at = ? WHERE email = ?')
  ->execute([$now->format('Y-m-d H:i:s'), $email]);

$uStmt = $pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
$uStmt->execute([$email]);
$user = $uStmt->fetch();
if (!$user) {
  json_response(['ok' => false, 'error' => 'User record not found.'], 404);
}

$token = create_user_session($pdo, (int)$user['id']);
$pass = ensure_and_format_pass($pdo, $cfg, $email);

json_response([
  'ok' => true,
  'token' => $token,
  'user' => sanitize_user_payload($user),
  'pass' => $pass,
  'message' => 'Email verified! Your 48-hour free access is now active.',
]);
