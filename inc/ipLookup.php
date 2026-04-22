<?php
/* File: ../inc/ipLookup.php */

header('Content-Type: application/json');
$cacheFile = __DIR__ . '/../logs/ip_lookup_cache.json';
$debugLog = [];

function logStep(array &$debugLog, string $message, $context = null): void
{
    $entry = ['message' => $message];
    if ($context !== null) {
        $entry['context'] = $context;
    }
    $debugLog[] = $entry;
}

function respond(array $payload): void
{
    echo json_encode($payload, JSON_PRETTY_PRINT);
    exit;
}

function curlLookup(string $url, string $providerName, array &$debugLog): array
{
    logStep($debugLog, 'Starting provider lookup', [
        'provider' => $providerName,
        'url' => $url
    ]);

    $ch = curl_init($url);
    if ($ch === false) {
        logStep($debugLog, 'curl_init failed', ['provider' => $providerName]);
        return [
            'success' => false,
            'error' => 'curl_init failed',
            'provider' => $providerName
        ];
    }

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_USERAGENT => 'analytics-iplookup/1.1'
    ]);

    $body = curl_exec($ch);
    $curlError = curl_error($ch);
    $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    logStep($debugLog, 'Provider response received', [
        'provider' => $providerName,
        'http_code' => $httpCode,
        'curl_error' => $curlError,
        'body_preview' => is_string($body) ? substr($body, 0, 300) : null
    ]);

    if ($body === false || $curlError !== '') {
        return [
            'success' => false,
            'error' => 'curl request failed',
            'provider' => $providerName,
            'curl_error' => $curlError,
            'http_code' => $httpCode
        ];
    }

    $decoded = json_decode($body, true);
    if (!is_array($decoded)) {
        return [
            'success' => false,
            'error' => 'invalid JSON from provider',
            'provider' => $providerName,
            'http_code' => $httpCode,
            'raw_body' => substr((string) $body, 0, 500)
        ];
    }

    return [
        'success' => true,
        'provider' => $providerName,
        'http_code' => $httpCode,
        'decoded' => $decoded
    ];
}

function normalizeIpwhoIs(string $ip, array $decoded): array
{
    if (empty($decoded['success'])) {
        return [
            'success' => false,
            'ip' => $ip,
            'error' => $decoded['message'] ?? 'ipwho.is lookup failed',
            'provider' => 'ipwho.is',
            'provider_response' => $decoded
        ];
    }

    return [
        'success' => true,
        'ip' => $ip,
        'provider' => 'ipwho.is',
        'country' => $decoded['country'] ?? '',
        'region' => $decoded['region'] ?? '',
        'city' => $decoded['city'] ?? '',
        'latitude' => $decoded['latitude'] ?? null,
        'longitude' => $decoded['longitude'] ?? null,
        'isp' => $decoded['connection']['isp'] ?? '',
        'org' => $decoded['connection']['org'] ?? '',
        'asn' => $decoded['connection']['asn'] ?? '',
        'provider_response' => $decoded
    ];
}

function normalizeFreeIpApi(string $ip, array $decoded): array
{
    $latitude = $decoded['latitude'] ?? $decoded['lat'] ?? null;
    $longitude = $decoded['longitude'] ?? $decoded['lon'] ?? null;

    if (
        empty($decoded['countryName']) &&
        empty($decoded['country_name']) &&
        empty($decoded['countryCode']) &&
        empty($decoded['country_code']) &&
        $latitude === null &&
        $longitude === null
    ) {
        return [
            'success' => false,
            'ip' => $ip,
            'error' => 'freeipapi lookup failed',
            'provider' => 'freeipapi.com',
            'provider_response' => $decoded
        ];
    }

    return [
        'success' => true,
        'ip' => $ip,
        'provider' => 'freeipapi.com',
        'country' => $decoded['countryName'] ?? $decoded['country_name'] ?? '',
        'region' => $decoded['regionName'] ?? $decoded['region_name'] ?? '',
        'city' => $decoded['cityName'] ?? $decoded['city_name'] ?? '',
        'latitude' => $latitude,
        'longitude' => $longitude,
        'isp' => $decoded['isp'] ?? '',
        'org' => $decoded['organization'] ?? $decoded['org'] ?? '',
        'asn' => $decoded['asn'] ?? '',
        'provider_response' => $decoded
    ];
}

function lookupWithFallbacks(string $ip, array &$debugLog): array
{
    $providers = [
        [
            'name' => 'ipwho.is',
            'url' => 'https://ipwho.is/' . rawurlencode($ip),
            'normalizer' => 'normalizeIpwhoIs'
        ],
        [
            'name' => 'freeipapi.com',
            'url' => 'https://freeipapi.com/api/json/' . rawurlencode($ip),
            'normalizer' => 'normalizeFreeIpApi'
        ]
    ];

    $attempts = [];

    foreach ($providers as $provider) {
        $rawResult = curlLookup($provider['url'], $provider['name'], $debugLog);

        if (empty($rawResult['success'])) {
            $attempts[] = $rawResult;
            continue;
        }

        $normalized = call_user_func($provider['normalizer'], $ip, $rawResult['decoded']);
        $attempts[] = [
            'provider' => $provider['name'],
            'success' => $normalized['success'],
            'error' => $normalized['error'] ?? null
        ];

        if (!empty($normalized['success'])) {
            $normalized['attempts'] = $attempts;
            return $normalized;
        }
    }

    return [
        'success' => false,
        'ip' => $ip,
        'error' => 'All lookup providers failed',
        'attempts' => $attempts
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
logStep($debugLog, 'Request received', ['method' => $method]);

$ips = [];

if ($method === 'GET') {
    $ip = trim((string) ($_GET['ip'] ?? ''));
    if ($ip !== '') {
        $ips[] = $ip;
    }
} else {
    $raw = file_get_contents('php://input');
    $json = json_decode($raw, true);

    logStep($debugLog, 'Parsed input body', [
        'raw_preview' => substr((string) $raw, 0, 500),
        'json_type' => gettype($json)
    ]);

    if (is_array($json)) {
        if (!empty($json['ip']) && is_string($json['ip'])) {
            $ips[] = trim($json['ip']);
        }

        if (!empty($json['ips']) && is_array($json['ips'])) {
            foreach ($json['ips'] as $candidate) {
                if (is_string($candidate)) {
                    $ips[] = trim($candidate);
                }
            }
        }
    }
}

$ips = array_values(array_unique(array_filter($ips, static function ($ip) {
    return $ip !== '';
})));

if (!$ips) {
    logStep($debugLog, 'No IPs provided');
    respond([
        'success' => false,
        'error' => 'No IP provided',
        'debug_log' => $debugLog
    ]);
}

$cache = [];

if (file_exists($cacheFile)) {
    $cacheJson = file_get_contents($cacheFile);
    $cacheDecoded = json_decode($cacheJson, true);
    if (is_array($cacheDecoded)) {
        $cache = $cacheDecoded;
    }
}
$results = [];
$cacheUpdated = false;
foreach ($ips as $ip) {
    if (!filter_var($ip, FILTER_VALIDATE_IP)) {
        logStep($debugLog, 'Invalid IP skipped', ['ip' => $ip]);
        $results[$ip] = [
            'success' => false,
            'ip' => $ip,
            'error' => 'Invalid IP format'
        ];
        continue;
    }

    if (isset($cache[$ip]) && is_array($cache[$ip])) {
        logStep($debugLog, 'Cache hit', ['ip' => $ip]);
        $results[$ip] = $cache[$ip];
        continue;
    }

    $results[$ip] = lookupWithFallbacks($ip, $debugLog);

    if (!empty($results[$ip]['success'])) {
        $cache[$ip] = $results[$ip];
        $cacheUpdated = true;
    }
}
if ($cacheUpdated) {
    file_put_contents($cacheFile, json_encode($cache, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX);
}
respond([
    'success' => true,
    'requested_count' => count($ips),
    'results' => $results,
    'debug_log' => $debugLog
]);