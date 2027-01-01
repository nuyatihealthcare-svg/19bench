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
  header('Access-Control-Allow-Headers: Content-Type');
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
