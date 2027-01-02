<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));
$orderId = trim((string)($body['razorpay_order_id'] ?? ''));
$paymentId = trim((string)($body['razorpay_payment_id'] ?? ''));
$signature = trim((string)($body['razorpay_signature'] ?? ''));

if ($orderId === '' || $paymentId === '' || $signature === '') {
  json_response(['ok' => false, 'error' => 'Incomplete Razorpay payment verification payload.'], 400);
}

// Verify HMAC-SHA256 signature strictly server-side
$expected = hash_hmac('sha256', $orderId . '|' . $paymentId, (string)$cfg['razorpay_key_secret']);
if (!hash_equals($expected, $signature)) {
  json_response(['ok' => false, 'error' => 'Invalid payment signature. Verification rejected.'], 403);
}

$pdo = get_pdo($cfg);
$pdo->beginTransaction();

try {
  $oStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE razorpay_order_id = ? AND email = ? FOR UPDATE');
  $oStmt->execute([$orderId, $email]);
  $order = $oStmt->fetch();

  if (!$order) {
    $pdo->rollBack();
    json_response(['ok' => false, 'error' => 'Order not found for this email.'], 404);
  }

  $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
  if ($order['status'] !== 'paid') {
    $updOrder = $pdo->prepare('UPDATE payment_orders SET razorpay_payment_id = ?, status = ?, paid_at = ? WHERE id = ?');
    $updOrder->execute([$paymentId, 'paid', $now->format('Y-m-d H:i:s'), $order['id']]);

    $uStmt = $pdo->prepare('SELECT id, pass_expires_at FROM user_passes WHERE email = ? FOR UPDATE');
    $uStmt->execute([$email]);
    $user = $uStmt->fetch();

    $days = (int)$order['days_granted'];
    $baseTime = $now;
    if ($user) {
      $curExp = new DateTimeImmutable($user['pass_expires_at'], new DateTimeZone('UTC'));
      if ($curExp > $now) {
        $baseTime = $curExp; // Stack purchased days onto remaining active pass!
      }
      $newExp = $baseTime->modify("+{$days} days");
      $updUser = $pdo->prepare('UPDATE user_passes SET pass_plan_code = ?, pass_expires_at = ? WHERE id = ?');
      $updUser->execute([$order['plan_code'], $newExp->format('Y-m-d H:i:s'), $user['id']]);
    } else {
      $newExp = $now->modify("+{$days} days");
      $insUser = $pdo->prepare('INSERT INTO user_passes (email, trial_started_at, pass_plan_code, pass_expires_at) VALUES (?, ?, ?, ?)');
      $insUser->execute([$email, $now->format('Y-m-d H:i:s'), $order['plan_code'], $newExp->format('Y-m-d H:i:s')]);
    }

    // If this was an institutional seat pack (inst_25 .. inst_500), update seat_limit & issue join code
    $allPlans = get_all_plans($cfg);
    $paidPlan = $allPlans[(string)$order['plan_code']] ?? null;
    if ($paidPlan && isset($paidPlan['seats'])) {
      $seats = (int)$paidPlan['seats'];
      $iuStmt = $pdo->prepare('SELECT id, institution_name, full_name FROM users WHERE email = ? LIMIT 1');
      $iuStmt->execute([$email]);
      $iu = $iuStmt->fetch();
      if ($iu) {
        $pdo->prepare("UPDATE users SET account_type = 'institution', seat_count = ? WHERE id = ?")->execute([$seats, (int)$iu['id']]);
        ensure_institution_join_code($pdo, (int)$iu['id'], (string)($iu['institution_name'] ?: $iu['full_name']), $seats);
      }
    }
  }

  $finalStmt = $pdo->prepare('SELECT email, trial_started_at, pass_plan_code, pass_expires_at FROM user_passes WHERE email = ? LIMIT 1');
  $finalStmt->execute([$email]);
  $final = $finalStmt->fetch();
  $pdo->commit();

  $expiresAt = new DateTimeImmutable($final['pass_expires_at'], new DateTimeZone('UTC'));
  $remainingSec = max(0, $expiresAt->getTimestamp() - $now->getTimestamp());

  json_response([
    'ok' => true,
    'configured' => true,
    'email' => $email,
    'status' => 'active',
    'planCode' => $final['pass_plan_code'],
    'trialStartedAt' => $final['trial_started_at'] . 'Z',
    'expiresAt' => $expiresAt->format('c'),
    'remainingSec' => $remainingSec,
    'paymentId' => $paymentId,
  ]);
} catch (Throwable $e) {
  if ($pdo->inTransaction()) $pdo->rollBack();
  json_response(['ok' => false, 'error' => 'Failed to finalize pass activation.'], 500);
}
