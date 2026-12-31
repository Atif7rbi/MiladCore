<?php
declare(strict_types=1);

ini_set('display_errors', '0');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_THROW_ON_ERROR);
    exit;
}

function expectedKeys(mixed $value, array $expected): bool
{
    if (!is_array($value)) return false;
    $keys = array_keys($value);
    sort($keys);
    return $keys === $expected;
}

function validTime(mixed $value): bool
{
    return is_int($value) && $value >= 946684800000 && $value <= 4133980800000;
}

function validSnapshot(mixed $snapshot): bool
{
    if (!expectedKeys($snapshot, ['client', 'mode', 'reminders', 'rev', 'target', 'targets', 'theme', 'v'])) return false;
    if ($snapshot['v'] !== 2 || !is_string($snapshot['client']) ||
        !preg_match('/\A[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\z/i', $snapshot['client']) ||
        !validTime($snapshot['rev']) ||
        !in_array($snapshot['theme'], ['gold', 'indigo', 'emerald'], true) ||
        !in_array($snapshot['mode'], ['both', 'hijri', 'gregorian', 'countdown'], true)) return false;

    $targets = $snapshot['targets'];
    $reminders = $snapshot['reminders'];
    if (!is_array($targets) || !array_is_list($targets) || count($targets) > 16 ||
        !is_array($reminders) || !array_is_list($reminders) || count($reminders) > 32) return false;

    $previous = 0;
    foreach ($targets as $target) {
        if (!expectedKeys($target, ['at', 'expiresAt']) || !validTime($target['at']) ||
            !validTime($target['expiresAt']) || $target['at'] < $previous ||
            $target['expiresAt'] < $target['at'] || $target['expiresAt'] - $target['at'] > 86400000) return false;
        $previous = $target['at'];
    }
    if (($targets[0]['at'] ?? null) !== $snapshot['target']) return false;

    $seen = [];
    foreach ($reminders as $reminder) {
        $named = expectedKeys($reminder, ['at', 'id', 'title']);
        if ($named && (!is_string($reminder['title']) || trim($reminder['title']) === '' ||
            !preg_match('/\A.{1,100}\z/us', $reminder['title']))) return false;
        if ((!$named && !expectedKeys($reminder, ['at', 'id'])) || !validTime($reminder['at']) ||
            !is_string($reminder['id']) || !preg_match('/\A[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}-(?:0|10|60|1440|10080)\z/i', $reminder['id']) ||
            isset($seen[$reminder['id']])) return false;
        $seen[$reminder['id']] = true;
    }
    return true;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'GET' && $method !== 'PUT') {
    header('Allow: GET, PUT');
    respond(405, ['error' => 'METHOD']);
}
if (($_SERVER['HTTPS'] ?? '') !== 'on' && ($_SERVER['SERVER_PORT'] ?? '') !== '443' && PHP_SAPI !== 'cli-server') {
    respond(403, ['error' => 'HTTPS_REQUIRED']);
}

$privateSetting = getenv('MILAD_PRIVATE_DIR') ?: ($_SERVER['MILAD_PRIVATE_DIR'] ?? '');
$private = $privateSetting === '' ? false : realpath($privateSetting);
$webroot = realpath($_SERVER['DOCUMENT_ROOT'] ?? __DIR__);
if (!$private || !$webroot || str_starts_with($private . '/', $webroot . '/') || !is_readable($private . '/config.php')) {
    respond(503, ['error' => 'UNCONFIGURED']);
}
$config = require $private . '/config.php';
$expected = $config[$method === 'PUT' ? 'write' : 'read'] ?? '';
// Apache may pass Authorization through a FastCGI redirect or expose the dedicated header.
$auth = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
$token = str_starts_with($auth, 'Bearer ') ? substr($auth, 7) : ($_SERVER['HTTP_X_MILAD_KEY'] ?? '');
if (!is_string($expected) || !preg_match('/\A[a-f0-9]{64}\z/', $expected) || !hash_equals($expected, $token)) {
    respond(401, ['error' => 'UNAUTHORIZED']);
}

$incoming = null;
if ($method === 'PUT') {
    $writer = $_SERVER['HTTP_X_MILAD_WRITER'] ?? '';
    $transfer = $_SERVER['HTTP_X_MILAD_TRANSFER'] ?? '';
    $uuid = '/\A[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\z/i';
    if (($writer !== '' && !preg_match($uuid, $writer)) ||
        ($transfer !== '' && ($writer === '' || ($transfer !== 'initial' && !preg_match($uuid, $transfer))))) {
        respond(400, ['error' => 'INVALID_WRITER']);
    }
    $input = file_get_contents('php://input', false, null, 0, 24577);
    if ($input === false || strlen($input) > 24576) respond(413, ['error' => 'SIZE']);
    $incoming = json_decode($input, true, 12);
    if (!validSnapshot($incoming)) respond(400, ['error' => 'INVALID_SNAPSHOT']);
}

umask(0077);
$path = $private . '/snapshot.json';
$lock = fopen($private . '/snapshot.lock', 'c');
if (!$lock || !flock($lock, $method === 'PUT' ? LOCK_EX : LOCK_SH)) respond(503, ['error' => 'STORAGE']);

try {
    $current = is_file($path) ? json_decode((string) file_get_contents($path), true, 12) : null;
    // The device identifier is private server state, never part of the Scriptable response.
    $activeWriter = $current['writer'] ?? 'initial';
    unset($current['writer']);
    if (is_file($path) && !validSnapshot($current)) respond(503, ['error' => 'STORAGE']);
    if ($method === 'GET') {
        if ($current === null) respond(404, ['error' => 'EMPTY']);
        respond(200, $current);
    }
    if ($current !== null) {
        if ($current['client'] !== $incoming['client']) respond(409, ['error' => 'OTHER_INSTALLATION']);
        $requestedWriter = $writer ?: 'initial';
        if ($activeWriter !== $requestedWriter && $transfer !== $activeWriter) {
            respond(409, ['error' => 'WRITER_CHANGED']);
        }
        if ($incoming['rev'] < $current['rev'] ||
            ($incoming['rev'] === $current['rev'] && $incoming != $current)) {
            respond(409, ['error' => 'STALE', 'rev' => $current['rev']]);
        }
        if ($incoming['rev'] === $current['rev'] && $activeWriter === $requestedWriter) {
            respond(200, ['rev' => $current['rev']]);
        }
    }

    if ($writer !== '') $incoming['writer'] = $writer;
    $raw = json_encode($incoming, JSON_THROW_ON_ERROR);
    $temporary = tempnam($private, 'pending-');
    if (!$temporary) respond(503, ['error' => 'STORAGE']);
    if (file_put_contents($temporary, $raw) !== strlen($raw) || !rename($temporary, $path)) {
        if (is_file($temporary)) unlink($temporary);
        respond(503, ['error' => 'STORAGE']);
    }
    respond(200, ['rev' => $incoming['rev']]);
} finally {
    flock($lock, LOCK_UN);
    fclose($lock);
}
