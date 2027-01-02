<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('auth_register', 10, 600);

$body = read_json_body();
$accountType = (($body['accountType'] ?? 'individual') === 'institution') ? 'institution' : 'individual';
$email = normalize_email((string)($body['email'] ?? ''));
$password = (string)($body['password'] ?? '');
$fullName = trim((string)($body['name'] ?? ''));
$phone = trim((string)($body['phone'] ?? ''));
$designation = trim((string)($body['designation'] ?? ''));
$institution = trim((string)($body['institute'] ?? ''));
$department = trim((string)($body['department'] ?? ''));
$seatCount = max(1, min(10000, (int)($body['seatCount'] ?? ($accountType === 'institution' ? 10 : 1))));

if ($fullName === '' || strlen($fullName) > 120) {
  json_response(['ok' => false, 'error' => 'Please enter your full name.'], 400);
}
if ($accountType === 'institution' && ($institution === '' || strlen($institution) > 190)) {
  json_response(['ok' => false, 'error' => 'Please enter your institution or company name.'], 400);
}
if (strlen($password) < 8 || strlen($password) > 128) {
  json_response(['ok' => false, 'error' => 'Password must be at least 8 characters.'], 400);
}

$pdo = get_pdo($cfg);
$stmt = $pdo->prepare('SELECT id, email_verified FROM users WHERE email = ? LIMIT 1');
$stmt->execute([$email]);
$existing = $stmt->fetch();

if ($existing && ((int)$existing['email_verified']) === 1) {
  json_response(['ok' => false, 'error' => 'An account with this email already exists. Please sign in instead.'], 409);
}

$passwordHash = password_hash($password, PASSWORD_DEFAULT);

if ($existing) {
  $upd = $pdo->prepare(
    'UPDATE users SET account_type = ?, password_hash = ?, full_name = ?, phone = ?, designation = ?, institution_name = ?, department = ?, seat_count = ? WHERE id = ?'
  );
  $upd->execute([
    $accountType,
    $passwordHash,
    $fullName,
    $phone !== '' ? substr($phone, 0, 40) : null,
    $designation !== '' ? substr($designation, 0, 100) : null,
    $institution !== '' ? substr($institution, 0, 190) : null,
    $department !== '' ? substr($department, 0, 140) : null,
    $seatCount,
    (int)$existing['id'],
  ]);
} else {
  $ins = $pdo->prepare(
    'INSERT INTO users (account_type, email, password_hash, full_name, phone, designation, institution_name, department, seat_count, email_verified) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)'
  );
  $ins->execute([
    $accountType,
    $email,
    $passwordHash,
    $fullName,
    $phone !== '' ? substr($phone, 0, 40) : null,
    $designation !== '' ? substr($designation, 0, 100) : null,
    $institution !== '' ? substr($institution, 0, 190) : null,
    $department !== '' ? substr($department, 0, 140) : null,
    $seatCount,
  ]);
}

$sent = issue_email_otp($pdo, $cfg, $email, $fullName);
if (!$sent) {
  json_response([
    'ok' => false,
    'error' => 'Account saved, but we could not send the verification email. Please verify Hostinger mail settings or try Resend Code.',
  ], 500);
}

json_response([
  'ok' => true,
  'needsVerification' => true,
  'email' => $email,
  'accountType' => $accountType,
  'message' => 'A 6-digit verification code has been sent to ' . $email . '. Check your inbox (and spam folder).',
]);
