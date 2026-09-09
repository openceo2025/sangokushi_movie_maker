<?php
// ---------------------------------------------------------------------------
// LAMP 用のバックアップ実装。Workers 版とまったく同じ API を返す。
//   GET  /api/project/{id}
//   POST /api/share    （要ログイン）
//   POST /api/upload   （要ログイン）
// 画像は /uploads/ に置き、Apache がそのまま配る。
// ---------------------------------------------------------------------------

declare(strict_types=1);

const GOOGLE_CLIENT_ID = '';                    // 本番では必ず設定する
const DATA_DIR         = __DIR__ . '/../data';  // 公開ディレクトリの外に置くこと
const UPLOAD_DIR       = __DIR__ . '/../public/uploads';
const UPLOAD_URL       = '/uploads';
const MAX_PROJECT_BYTES = 3000000;
const MAX_IMAGE_BYTES   = 2000000;

header('Content-Type: application/json; charset=utf-8');

function fail(int $status, string $message): never
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    echo $message;
    exit;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    if (!is_dir(DATA_DIR)) {
        mkdir(DATA_DIR, 0770, true);
    }
    $pdo = new PDO('sqlite:' . DATA_DIR . '/seiryokuzu.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            owner TEXT NOT NULL,
            title TEXT,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL
        )'
    );
    return $pdo;
}

/** Google の ID トークンを tokeninfo で確かめる。 */
function identity(): ?array
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (stripos($header, 'Bearer ') !== 0) {
        return null;
    }
    $token = trim(substr($header, 7));
    if ($token === '') {
        return null;
    }
    $url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' . urlencode($token);
    $raw = @file_get_contents($url, false, stream_context_create([
        'http' => ['timeout' => 5, 'ignore_errors' => true],
    ]));
    if ($raw === false) {
        return null;
    }
    $claims = json_decode($raw, true);
    if (!is_array($claims) || !isset($claims['sub'])) {
        return null;
    }
    if (GOOGLE_CLIENT_ID !== '' && ($claims['aud'] ?? '') !== GOOGLE_CLIENT_ID) {
        return null;
    }
    $iss = $claims['iss'] ?? '';
    if ($iss !== 'accounts.google.com' && $iss !== 'https://accounts.google.com') {
        return null;
    }
    if ((int)($claims['exp'] ?? 0) * 1000 < (int)(microtime(true) * 1000)) {
        return null;
    }
    return ['sub' => (string)$claims['sub'], 'email' => (string)($claims['email'] ?? '')];
}

function body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > MAX_PROJECT_BYTES + 100000) {
        fail(413, 'データが大きすぎます');
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function newId(): string
{
    return substr(bin2hex(random_bytes(8)), 0, 12);
}

$path   = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' && preg_match('#/api/project/([A-Za-z0-9_-]{1,64})$#', $path, $m)) {
    $stmt = db()->prepare('SELECT data FROM projects WHERE id = ?');
    $stmt->execute([$m[1]]);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
        fail(404, '見つかりませんでした');
    }
    header('Cache-Control: public, max-age=60');
    echo '{"project":' . $row['data'] . '}';
    exit;
}

if ($method === 'POST' && str_ends_with($path, '/api/upload')) {
    $who = identity();
    if (!$who) {
        fail(401, 'ログインが必要です');
    }
    $dataUrl = (string)(body()['dataUrl'] ?? '');
    if (!preg_match('#^data:(image/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$#', $dataUrl, $m)) {
        fail(400, '画像を読み取れませんでした');
    }
    $bytes = base64_decode($m[3], true);
    if ($bytes === false || strlen($bytes) > MAX_IMAGE_BYTES) {
        fail(413, '画像が大きすぎます');
    }
    $ext  = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif'][$m[1]];
    $name = substr(hash('sha256', $bytes), 0, 32) . '.' . $ext;
    if (!is_dir(UPLOAD_DIR)) {
        mkdir(UPLOAD_DIR, 0775, true);
    }
    file_put_contents(UPLOAD_DIR . '/' . $name, $bytes);
    echo json_encode(['url' => UPLOAD_URL . '/' . $name]);
    exit;
}

if ($method === 'POST' && str_ends_with($path, '/api/share')) {
    $who = identity();
    if (!$who) {
        fail(401, 'ログインが必要です');
    }
    $project = body()['project'] ?? null;
    if (!is_array($project)) {
        fail(400, 'データがありません');
    }
    $data = json_encode($project, JSON_UNESCAPED_UNICODE);
    if ($data === false || strlen($data) > MAX_PROJECT_BYTES) {
        fail(413, 'データが大きすぎます');
    }
    $id = newId();
    $stmt = db()->prepare('INSERT INTO projects (id, owner, title, data, created_at) VALUES (?, ?, ?, ?, ?)');
    $stmt->execute([$id, $who['sub'], mb_substr((string)($project['title'] ?? ''), 0, 120), $data, (int)(microtime(true) * 1000)]);
    echo json_encode(['id' => $id]);
    exit;
}

fail(404, 'そのAPIはありません');
