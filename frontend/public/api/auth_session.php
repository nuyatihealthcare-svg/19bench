<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('auth_session', 30, 60);

$body = read_json_body();
$token = extract_bearer_token();
if ($token === '') {
  json_response(['ok' => false, 'error' => 'Missing session token.'], 401);
}

$pdo = get_pdo($cfg);
$hash = hash('sha256', $token);

if (($body['action'] ?? '') === 'logout') {
  $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([$hash]);
  json_response(['ok' => true]);
}

$now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
$stmt = $pdo->prepare(
  'SELECT u.*, s.expires_at AS session_expires_at FROM user_sessions s INNER JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? LIMIT 1'
);
$stmt->execute([$hash]);
$row = $stmt->fetch();

if (!$row) {
  json_response(['ok' => false, 'error' => 'Session expired. Please sign in again.'], 401);
}

$sessExp = new DateTimeImmutable($row['session_expires_at'], new DateTimeZone('UTC'));
if ($sessExp->getTimestamp() < $now->getTimestamp()) {
  $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([$hash]);
  json_response(['ok' => false, 'error' => 'Session expired. Please sign in again.'], 401);
}

if ((int)$row['email_verified'] !== 1) {
  json_response(['ok' => false, 'error' => 'Email verification required.'], 403);
}

$pass = ensure_and_format_pass($pdo, $cfg, (string)$row['email']);

json_response([
  'ok' => true,
  'user' => sanitize_user_payload($row),
  'pass' => $pass,
]);
