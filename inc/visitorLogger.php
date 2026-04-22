<?php
/* File: ../inc/visitorLogger.php */

/* ---- HARD SAFETY GUARDS ---- */
if (defined('BW_VISITOR_LOGGER_RUNNING')) {
    exit;
}
define('BW_VISITOR_LOGGER_RUNNING', true);

set_time_limit(2);
ignore_user_abort(true);

header("Content-Type: text/plain");

/* ---- paths ---- */
$logDir = __DIR__ . "/../logs";
$visitsFile = $logDir . "/visits.log";
$uniqueFile = $logDir . "/unique_visitors.json";

/* ---- ensure logs dir ---- */
if (!is_dir($logDir)) {
    if (!mkdir($logDir, 0775, true)) {
        echo "console.error('visitorLogger: failed to create ../logs directory');";
        exit;
    }
}

/* ---- read raw input ---- */
$raw = file_get_contents("php://input");
$data = json_decode($raw, true);

if (!$data) {
    echo "console.error('visitorLogger: invalid JSON payload', " . json_encode($raw) . ");";
    exit;
}
/* ---- resolve IP ---- */
$ip = $_SERVER['REMOTE_ADDR'] ?? 'UNKNOWN';
if (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
    $ip = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'])[0];
}

/* ---- normalize fields ---- */
$timestamp = date("c");
$url = $data['url'] ?? '';
$path = $data['path'] ?? '';
$referrer = $data['referrer'] ?? '';
$sourceName = $data['sourceName'] ?? 'Direct';
$utm_source = $data['utm_source'] ?? '';
$utm_medium = $data['utm_medium'] ?? '';
$utm_campaign = $data['utm_campaign'] ?? '';
$userAgent = $data['userAgent'] ?? '';
$timezone = $data['timezone'] ?? '';

$visitRow = [
    "ts" => $timestamp,
    "ip" => $ip,
    "url" => $url,
    "path" => $path,
    "source" => $sourceName,
    "utm_source" => $utm_source,
    "utm_medium" => $utm_medium,
    "utm_campaign" => $utm_campaign,
    "referrer" => $referrer,
    "ua" => $userAgent,
    "tz" => $timezone
];

/* ---- append visits (JSONL) ---- */
$visitLine = json_encode($visitRow) . PHP_EOL;

if (file_put_contents($visitsFile, $visitLine, FILE_APPEND | LOCK_EX) === false) {
    echo "console.error('visitorLogger: failed writing visits.log', " . json_encode($visitRow) . ");";
    exit;
}

/* ---- unique visitors ---- */
$unique = [];

if (file_exists($uniqueFile)) {
    $existing = file_get_contents($uniqueFile);
    $decoded = json_decode($existing, true);
    if (is_array($decoded)) {
        $unique = $decoded;
    }
}

if (!isset($unique[$ip])) {
    $unique[$ip] = [
        "ip" => $ip,
        "firstSeen" => $timestamp,
        "lastSeen" => $timestamp,
        "totalVisits" => 1,
        "lastSource" => $sourceName,
        "sourcesSeen" => [
            $sourceName => 1
        ]
    ];
} else {
    $unique[$ip]["lastSeen"] = $timestamp;
    $unique[$ip]["totalVisits"]++;
    $unique[$ip]["lastSource"] = $sourceName;

    if (!isset($unique[$ip]["sourcesSeen"][$sourceName])) {
        $unique[$ip]["sourcesSeen"][$sourceName] = 1;
    } else {
        $unique[$ip]["sourcesSeen"][$sourceName]++;
    }
}

/* ---- write unique visitors (NO LOCK_EX) ---- */
if (file_put_contents($uniqueFile, json_encode($unique, JSON_PRETTY_PRINT), LOCK_EX) === false) {
    echo "console.error('visitorLogger: failed writing unique_visitors.json', " . json_encode($unique[$ip] ?? []) . ");";
    exit;
}

/* ---- success ---- */
echo "OK";
