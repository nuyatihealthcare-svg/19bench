<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('check_pass', 20, 60);

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));
$pdo = get_pdo($cfg);

$stmt = $pdo->prepare('SELECT email, trial_started_at, pass_plan_code, pass_expires_at FROM user_passes WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$row = $stmt->fetch();

$now = new DateTimeImmutable('now', new DateTimeZone('UTC'));

if (!$row) {
  // First-time user: start ONE 48-hour server-side trial
  $trialSec = (int)($cfg['trial_seconds'] ?? 48 * 3600);
  $expires = $now->modify("+{$trialSec} seconds");
  $ins = $pdo->prepare('INSERT INTO user_passes (email, trial_started_at, pass_plan_code, pass_expires_at) VALUES (?, ?, ?, ?)');
  $ins->execute([
    $email,
    $now->format('Y-m-d H:i:s'),
    'trial_48h',
    $expires->format('Y-m-d H:i:s'),
  ]);
  $row = [
    'email' => $email,
    'trial_started_at' => $now->format('Y-m-d H:i:s'),
    'pass_plan_code' => 'trial_48h',
    'pass_expires_at' => $expires->format('Y-m-d H:i:s'),
  ];
}

$expiresAt = new DateTimeImmutable($row['pass_expires_at'], new DateTimeZone('UTC'));
$remainingSec = max(0, $expiresAt->getTimestamp() - $now->getTimestamp());
$planCode = (string)$row['pass_plan_code'];
$status = $remainingSec <= 0
  ? 'expired'
  : ($planCode === 'trial_48h' ? 'trial' : 'active');

json_response([
  'ok' => true,
  'configured' => true,
  'email' => $email,
  'status' => $status,
  'planCode' => $planCode,
  'trialStartedAt' => $row['trial_started_at'] . 'Z',
  'expiresAt' => $expiresAt->format('c'),
  'remainingSec' => $remainingSec,
]);
