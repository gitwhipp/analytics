<?php
header('Content-Type: application/json');

$mapKey = isset($_GET['mapKey']) ? trim((string) $_GET['mapKey']) : '';
$mapKey = preg_replace('/[^a-zA-Z0-9_-]/', '', $mapKey);

if ($mapKey === '') {
    echo json_encode([
        'status' => 'error',
        'message' => 'Missing or invalid mapKey'
    ]);
    exit;
}

$dir = dirname(__DIR__) . '/data/maps/' . $mapKey;
$file = $dir . '/calibrationPoints.json';

if (!file_exists($file)) {
    echo json_encode([
        'status' => 'success',
        'mapKey' => $mapKey,
        'points' => [],
        'count' => 0
    ]);
    exit;
}

$decoded = json_decode(file_get_contents($file), true);

if (!is_array($decoded)) {
    echo json_encode([
        'status' => 'error',
        'message' => 'Calibration points file is invalid JSON'
    ]);
    exit;
}

$points = array_values(array_filter($decoded, function ($point) {
    return is_array($point)
        && isset($point['id']) && is_string($point['id'])
        && isset($point['title']) && is_string($point['title'])
        && isset($point['lat']) && is_numeric($point['lat'])
        && isset($point['lng']) && is_numeric($point['lng'])
        && isset($point['x']) && is_numeric($point['x'])
        && isset($point['y']) && is_numeric($point['y']);
}));

echo json_encode([
    'status' => 'success',
    'mapKey' => $mapKey,
    'points' => $points,
    'count' => count($points)
]);