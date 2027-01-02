<?php
declare(strict_types=1);

function load_19bench_config(): array {
  $path = __DIR__ . '/config.php';
  if (!file_exists($path)) {
    json_response(['ok' => false, 'configured' => false, 'error' => 'API not configured yet on server. Copy config.example.php to config.php.'], 503);
  }
  return require $path;
}

function send_cors(array $cfg): void {
  $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
  $allowed = $cfg['allowed_origin'] ?? 'https://19bench.com';
  if ($origin === $allowed || $origin === 'https://www.19bench.com' || str_starts_with($origin, 'http://localhost:')) {
    header("Access-Control-Allow-Origin: {$origin}");
  } else {
    header("Access-Control-Allow-Origin: {$allowed}");
  }
  header('Access-Control-Allow-Methods: POST, OPTIONS');
  header('Access-Control-Allow-Headers: Content-Type, Authorization');
  header('Content-Type: application/json; charset=utf-8');
  if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
  }
}

function json_response(array $payload, int $status = 200): void {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($payload);
  exit;
}

function read_json_body(): array {
  $raw = file_get_contents('php://input') ?: '';
  $data = json_decode($raw, true);
  return is_array($data) ? $data : [];
}

function get_pdo(array $cfg): PDO {
  $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $cfg['db_host'], $cfg['db_name']);
  return new PDO($dsn, $cfg['db_user'], $cfg['db_pass'], [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
  ]);
}

function normalize_email(string $raw): string {
  $email = strtolower(trim($raw));
  if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) {
    json_response(['ok' => false, 'error' => 'Please enter a valid email address.'], 400);
  }
  return $email;
}

/** Lightweight per-IP sliding-window rate limiter to deter trial/order abuse. */
function enforce_rate_limit(string $bucket, int $maxReq = 15, int $windowSec = 60): void {
  $ip = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
  $key = preg_replace('/[^a-zA-Z0-9_-]/', '_', $bucket . '_' . hash('sha256', (string)$ip));
  $file = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . '19b_rl_' . $key . '.json';
  $now = time();
  $hits = [];
  if (file_exists($file)) {
    $raw = @file_get_contents($file);
    $parsed = $raw ? json_decode($raw, true) : null;
    if (is_array($parsed)) {
      $hits = array_values(array_filter($parsed, fn($t) => is_int($t) && ($now - $t) < $windowSec));
    }
  }
  if (count($hits) >= $maxReq) {
    json_response(['ok' => false, 'error' => 'Too many requests. Please wait a minute and try again.'], 429);
  }
  $hits[] = $now;
  @file_put_contents($file, json_encode($hits), LOCK_EX);
}

function sanitize_user_payload(array $u): array {
  return [
    'id' => (int)$u['id'],
    'accountType' => (string)$u['account_type'],
    'email' => (string)$u['email'],
    'name' => (string)$u['full_name'],
    'phone' => (string)($u['phone'] ?? ''),
    'designation' => (string)($u['designation'] ?? ''),
    'institute' => (string)($u['institution_name'] ?? ''),
    'department' => (string)($u['department'] ?? ''),
    'seatCount' => (int)($u['seat_count'] ?? 1),
    'emailVerified' => ((int)($u['email_verified'] ?? 0)) === 1,
  ];
}

function ensure_and_format_pass(PDO $pdo, array $cfg, string $email): array {
  $stmt = $pdo->prepare('SELECT email, trial_started_at, pass_plan_code, pass_expires_at FROM user_passes WHERE email = ? LIMIT 1');
  $stmt->execute([$email]);
  $row = $stmt->fetch();
  $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));

  if (!$row) {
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
  $planCode = (string)$row['pass_plan_code'];
  $instName = '';

  $instPass = resolve_inherited_institution_pass($pdo, $email);
  if ($instPass) {
    $instExp = new DateTimeImmutable($instPass['pass_expires_at'], new DateTimeZone('UTC'));
    if ($instExp->getTimestamp() > $expiresAt->getTimestamp()) {
      $expiresAt = $instExp;
      $planCode = (string)$instPass['pass_plan_code'];
      $instName = (string)($instPass['institution_name'] ?? '');
    }
  }

  $remainingSec = max(0, $expiresAt->getTimestamp() - $now->getTimestamp());
  $status = $remainingSec <= 0
    ? 'expired'
    : ($planCode === 'trial_48h' ? 'trial' : 'active');

  return [
    'email' => $email,
    'status' => $status,
    'planCode' => $planCode,
    'trialStartedAt' => $row['trial_started_at'] . 'Z',
    'expiresAt' => $expiresAt->format('c'),
    'remainingSec' => $remainingSec,
    'institutionName' => $instName,
  ];
}

function create_user_session(PDO $pdo, int $userId): string {
  $token = bin2hex(random_bytes(32));
  $hash = hash('sha256', $token);
  $exp = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->modify('+30 days');
  $ins = $pdo->prepare('INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)');
  $ins->execute([$userId, $hash, $exp->format('Y-m-d H:i:s')]);
  return $token;
}

function extract_bearer_token(): string {
  $hdr = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (preg_match('/^Bearer\s+([a-f0-9]{64})$/i', trim($hdr), $m)) {
    return strtolower($m[1]);
  }
  return '';
}

function issue_email_otp(PDO $pdo, array $cfg, string $email, string $fullName, string $purpose = 'verify'): bool {
  // Invalidate any previous unconsumed codes for this email
  $upd = $pdo->prepare('UPDATE email_otps SET consumed = 1 WHERE email = ? AND consumed = 0');
  $upd->execute([$email]);

  $code = (string)random_int(100000, 999999);
  $hash = hash('sha256', $code);
  $exp = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->modify('+15 minutes');
  $ins = $pdo->prepare('INSERT INTO email_otps (email, otp_hash, expires_at) VALUES (?, ?, ?)');
  $ins->execute([$email, $hash, $exp->format('Y-m-d H:i:s')]);

  $from = trim((string)($cfg['mail_from'] ?? 'no-reply@19bench.com'));
  $safeName = preg_replace('/[\r\n]+/', ' ', $fullName) ?: 'Researcher';

  if ($purpose === 'reset') {
    $subject = 'Reset Your 19Bench Password — Code: ' . $code;
    $body = "Hello {$safeName},\n\n"
      . "We received a request to reset your 19Bench password. Use this 6-digit recovery code:\n\n"
      . "    {$code}\n\n"
      . "This code expires in 15 minutes. Enter it on 19bench.com along with your new password.\n\n"
      . "If you did not request a password reset, you can safely ignore this email — your account stays secure.\n\n"
      . "— 19Bench Formulation & Analytical AI\nhttps://19bench.com\n";
  } else {
    $subject = 'Your 19Bench Verification Code: ' . $code;
    $body = "Hello {$safeName},\n\n"
      . "Your 19Bench email verification code is:\n\n"
      . "    {$code}\n\n"
      . "This code expires in 15 minutes. Enter it on 19bench.com to verify your email and unlock your 48-hour free trial.\n\n"
      . "If you did not request this code, you can safely ignore this email.\n\n"
      . "— 19Bench Formulation & Analytical AI\nhttps://19bench.com\n";
  }

  $headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    "From: 19Bench <{$from}>",
    "Reply-To: support@19bench.com",
    'X-Mailer: PHP/' . PHP_VERSION,
  ];
  return @mail($email, $subject, $body, implode("\r\n", $headers));
}

function get_institution_seat_plans(): array {
  return [
    'inst_25'  => ['label' => 'Institution · 25 Seats (Annual)',  'days' => 365, 'seats' => 25,  'INR' => 1747500,  'USD' => 72500],
    'inst_50'  => ['label' => 'Institution · 50 Seats (Annual)',  'days' => 365, 'seats' => 50,  'INR' => 2995000,  'USD' => 125000],
    'inst_75'  => ['label' => 'Institution · 75 Seats (Annual)',  'days' => 365, 'seats' => 75,  'INR' => 4117500,  'USD' => 165000],
    'inst_100' => ['label' => 'Institution · 100 Seats (Annual)', 'days' => 365, 'seats' => 100, 'INR' => 4990000,  'USD' => 190000],
    'inst_150' => ['label' => 'Institution · 150 Seats (Annual)', 'days' => 365, 'seats' => 150, 'INR' => 6735000,  'USD' => 255000],
    'inst_200' => ['label' => 'Institution · 200 Seats (Annual)', 'days' => 365, 'seats' => 200, 'INR' => 7980000,  'USD' => 300000],
    'inst_300' => ['label' => 'Institution · 300 Seats (Annual)', 'days' => 365, 'seats' => 300, 'INR' => 10470000, 'USD' => 390000],
    'inst_500' => ['label' => 'Institution · 500 Seats (Annual)', 'days' => 365, 'seats' => 500, 'INR' => 14950000, 'USD' => 550000],
  ];
}

function get_all_plans(array $cfg): array {
  $base = is_array($cfg['plans'] ?? null) ? $cfg['plans'] : [];
  return array_merge($base, get_institution_seat_plans());
}

function generate_join_code(string $institutionName): string {
  $slug = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $institutionName) ?: 'LAB');
  $prefix = substr($slug, 0, 5);
  $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  $rand = '';
  for ($i = 0; $i < 4; $i++) {
    $rand .= $alphabet[random_int(0, strlen($alphabet) - 1)];
  }
  return "19B-{$prefix}-{$rand}";
}

function ensure_institution_join_code(PDO $pdo, int $instUserId, string $instName, int $seatLimit): array {
  $stmt = $pdo->prepare('SELECT * FROM institution_join_codes WHERE institution_user_id = ? LIMIT 1');
  $stmt->execute([$instUserId]);
  $row = $stmt->fetch();
  if ($row) {
    if ($seatLimit > 0 && (int)$row['seat_limit'] !== $seatLimit) {
      $pdo->prepare('UPDATE institution_join_codes SET seat_limit = ? WHERE id = ?')->execute([$seatLimit, (int)$row['id']]);
      $row['seat_limit'] = $seatLimit;
    }
    return $row;
  }
  $code = generate_join_code($instName);
  $ins = $pdo->prepare('INSERT INTO institution_join_codes (institution_user_id, join_code, seat_limit, is_active) VALUES (?, ?, ?, 1)');
  $ins->execute([$instUserId, $code, max(1, $seatLimit)]);
  return [
    'institution_user_id' => $instUserId,
    'join_code' => $code,
    'seat_limit' => max(1, $seatLimit),
    'is_active' => 1,
  ];
}

function require_auth_user(PDO $pdo): array {
  $token = extract_bearer_token();
  if ($token === '') {
    json_response(['ok' => false, 'error' => 'Please sign in first.'], 401);
  }
  $hash = hash('sha256', $token);
  $stmt = $pdo->prepare(
    'SELECT u.*, s.expires_at AS session_expires_at FROM user_sessions s INNER JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? LIMIT 1'
  );
  $stmt->execute([$hash]);
  $row = $stmt->fetch();
  if (!$row) {
    json_response(['ok' => false, 'error' => 'Session expired. Please sign in again.'], 401);
  }
  $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
  $sessExp = new DateTimeImmutable($row['session_expires_at'], new DateTimeZone('UTC'));
  if ($sessExp->getTimestamp() < $now->getTimestamp()) {
    $pdo->prepare('DELETE FROM user_sessions WHERE token_hash = ?')->execute([$hash]);
    json_response(['ok' => false, 'error' => 'Session expired. Please sign in again.'], 401);
  }
  if ((int)$row['email_verified'] !== 1) {
    json_response(['ok' => false, 'error' => 'Email verification required.'], 403);
  }
  return $row;
}

function resolve_inherited_institution_pass(PDO $pdo, string $studentEmail): ?array {
  $stmt = $pdo->prepare(
    'SELECT ip.pass_plan_code, ip.pass_expires_at, iu.institution_name, iu.department
     FROM users su
     INNER JOIN institution_members im ON im.student_user_id = su.id
     INNER JOIN users iu ON iu.id = im.institution_user_id
     INNER JOIN user_passes ip ON ip.email = iu.email
     WHERE su.email = ? LIMIT 1'
  );
  $stmt->execute([$studentEmail]);
  $row = $stmt->fetch();
  return $row ?: null;
}


