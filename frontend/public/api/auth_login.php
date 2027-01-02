<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('auth_login', 15, 300);

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));
$password = (string)($body['password'] ?? '');

if ($password === '') {
  json_response(['ok' => false, 'error' => 'Please enter your password.'], 400);
}

$pdo = get_pdo($cfg);
$stmt = $pdo->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$user = $stmt->fetch();

if (!$user || !password_verify($password, (string)$user['password_hash'])) {
  json_response(['ok' => false, 'error' => 'Invalid email or password.'], 401);
}

if ((int)$user['email_verified'] !== 1) {
  issue_email_otp($pdo, $cfg, $email, (string)$user['full_name']);
  json_response([
    'ok' => false,
    'needsVerification' => true,
    'email' => $email,
    'error' => 'Please verify your email first. We sent a fresh 6-digit code to ' . $email . '.',
  ], 403);
}

$token = create_user_session($pdo, (int)$user['id']);
$pass = ensure_and_format_pass($pdo, $cfg, $email);

json_response([
  'ok' => true,
  'token' => $token,
  'user' => sanitize_user_payload($user),
  'pass' => $pass,
]);
