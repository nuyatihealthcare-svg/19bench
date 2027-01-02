<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('institution_manage', 20, 60);

$pdo = get_pdo($cfg);
$user = require_auth_user($pdo);

if (($user['account_type'] ?? 'individual') !== 'institution') {
  json_response(['ok' => false, 'error' => 'Only institutional accounts can manage department join codes and seats.'], 403);
}

$instId = (int)$user['id'];
$instName = (string)($user['institution_name'] ?: $user['full_name']);
$seatLimit = max(1, (int)($user['seat_count'] ?? 25));

$jc = ensure_institution_join_code($pdo, $instId, $instName, $seatLimit);

$body = read_json_body();
if (($body['action'] ?? '') === 'regenerate') {
  $newCode = generate_join_code($instName);
  $pdo->prepare('UPDATE institution_join_codes SET join_code = ? WHERE institution_user_id = ?')
    ->execute([$newCode, $instId]);
  $jc['join_code'] = $newCode;
}

$cntStmt = $pdo->prepare('SELECT COUNT(*) AS cnt FROM institution_members WHERE institution_user_id = ?');
$cntStmt->execute([$instId]);
$seatsUsed = (int)($cntStmt->fetch()['cnt'] ?? 0);

$mStmt = $pdo->prepare(
  'SELECT u.full_name, u.email, u.designation, m.joined_at
   FROM institution_members m
   INNER JOIN users u ON u.id = m.student_user_id
   WHERE m.institution_user_id = ?
   ORDER BY m.joined_at DESC
   LIMIT 200'
);
$mStmt->execute([$instId]);
$members = $mStmt->fetchAll();

$pass = ensure_and_format_pass($pdo, $cfg, (string)$user['email']);

json_response([
  'ok' => true,
  'joinCode' => (string)$jc['join_code'],
  'seatLimit' => (int)$jc['seat_limit'],
  'seatsUsed' => $seatsUsed,
  'isActive' => ((int)($jc['is_active'] ?? 1)) === 1,
  'members' => $members,
  'pass' => $pass,
]);
