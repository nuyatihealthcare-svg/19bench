<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

$cfg = load_19bench_config();
send_cors($cfg);
enforce_rate_limit('create_order', 10, 60);

$body = read_json_body();
$email = normalize_email((string)($body['email'] ?? ''));
$planCode = (string)($body['planCode'] ?? '');
$currency = strtoupper((string)($body['currency'] ?? 'INR'));

if (!in_array($currency, ['INR', 'USD'], true)) {
  json_response(['ok' => false, 'error' => 'Unsupported currency. Use INR or USD.'], 400);
}
$allPlans = get_all_plans($cfg);
if (!isset($allPlans[$planCode])) {
  json_response(['ok' => false, 'error' => 'Invalid pass plan selected.'], 400);
}

$plan = $allPlans[$planCode];
$amountSubunits = (int)$plan[$currency];
$days = (int)$plan['days'];
$seats = (int)($plan['seats'] ?? 1);
$receipt = '19b_' . substr(hash('sha256', $email . microtime(true)), 0, 18);

// Create authoritative order with Razorpay REST API
$ch = curl_init('https://api.razorpay.com/v1/orders');
curl_setopt_array($ch, [
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_POST => true,
  CURLOPT_USERPWD => $cfg['razorpay_key_id'] . ':' . $cfg['razorpay_key_secret'],
  CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
  CURLOPT_POSTFIELDS => json_encode([
    'amount' => $amountSubunits,
    'currency' => $currency,
    'receipt' => $receipt,
    'notes' => [
      'email' => $email,
      'plan_code' => $planCode,
      'days' => (string)$days,
    ],
  ]),
  CURLOPT_TIMEOUT => 20,
]);
$rawResp = curl_exec($ch);
$httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlErr = curl_error($ch);
curl_close($ch);

if ($rawResp === false || $httpCode < 200 || $httpCode >= 300) {
  json_response(['ok' => false, 'error' => 'Razorpay order creation failed.', 'detail' => $curlErr ?: $rawResp], 502);
}

$rzpOrder = json_decode((string)$rawResp, true);
$orderId = (string)($rzpOrder['id'] ?? '');
if ($orderId === '') {
  json_response(['ok' => false, 'error' => 'Missing Razorpay order ID.'], 502);
}

$pdo = get_pdo($cfg);
$ins = $pdo->prepare('INSERT INTO payment_orders (email, plan_code, currency, amount_subunits, days_granted, razorpay_order_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)');
$ins->execute([$email, $planCode, $currency, $amountSubunits, $days, $orderId, 'created']);

json_response([
  'ok' => true,
  'keyId' => $cfg['razorpay_key_id'],
  'orderId' => $orderId,
  'amount' => $amountSubunits,
  'currency' => $currency,
  'planCode' => $planCode,
  'label' => $plan['label'],
  'days' => $days,
]);
