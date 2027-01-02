<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('institution_join', 15, 60);

$pdo = get_pdo($cfg);
$student = require_auth_user($pdo);
$body = read_json_body();
$joinCode = strtoupper(trim((string)($body['joinCode'] ?? '')));

if ($joinCode === '' || strlen($joinCode) > 32) {
  json_response(['ok' => false, 'error' => 'Please enter a valid department join code (e.g., 19B-NIPER-4K8P).'], 400);
}

$jcStmt = $pdo->prepare(
  'SELECT jc.*, iu.email AS inst_email, iu.institution_name, iu.department
   FROM institution_join_codes jc
   INNER JOIN users iu ON iu.id = jc.institution_user_id
   WHERE jc.join_code = ? AND jc.is_active = 1 LIMIT 1'
);
$jcStmt->execute([$joinCode]);
$jc = $jcStmt->fetch();

if (!$jc) {
  json_response(['ok' => false, 'error' => 'Join code not found or inactive. Please check with your department admin.'], 404);
}

$instId = (int)$jc['institution_user_id'];
$studentId = (int)$student['id'];

if ($instId === $studentId) {
  json_response(['ok' => false, 'error' => 'You are the owner of this institutional join code.'], 400);
}

// Check if already joined this institution
$exStmt = $pdo->prepare('SELECT institution_user_id FROM institution_members WHERE student_user_id = ? LIMIT 1');
$exStmt->execute([$studentId]);
$existing = $exStmt->fetch();

if (!$existing) {
  $cntStmt = $pdo->prepare('SELECT COUNT(*) AS cnt FROM institution_members WHERE institution_user_id = ?');
  $cntStmt->execute([$instId]);
  $seatsUsed = (int)($cntStmt->fetch()['cnt'] ?? 0);
  $seatLimit = (int)$jc['seat_limit'];
  if ($seatsUsed >= $seatLimit) {
    json_response(['ok' => false, 'error' => "All {$seatLimit} seats for this institution are currently in use. Ask your admin to upgrade seats."], 409);
  }
  $pdo->prepare('INSERT INTO institution_members (institution_user_id, student_user_id) VALUES (?, ?)')
    ->execute([$instId, $studentId]);
} elseif ((int)$existing['institution_user_id'] !== $instId) {
  json_response(['ok' => false, 'error' => 'Your account is already linked to another institution.'], 409);
}

$pass = ensure_and_format_pass($pdo, $cfg, (string)$student['email']);

json_response([
  'ok' => true,
  'institutionName' => (string)($jc['institution_name'] ?: 'Institution'),
  'department' => (string)($jc['department'] ?? ''),
  'pass' => $pass,
  'message' => 'Joined ' . ($jc['institution_name'] ?: 'Institution') . ' successfully! Your institutional access is now synced.',
]);
