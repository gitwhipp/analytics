<?php
if (!defined('BW_VERSION')) {
    define('BW_VERSION', '1.0.002');
}
$docRoot = rtrim(str_replace('\\', '/', $_SERVER['DOCUMENT_ROOT'] ?? ''), '/');
$thisDir = rtrim(str_replace('\\', '/', __DIR__), '/');
$bwPackageBase = $docRoot && str_starts_with($thisDir, $docRoot) ? substr($thisDir, strlen($docRoot)) : '';
?>
<script
    src="<?= htmlspecialchars($bwPackageBase, ENT_QUOTES, 'UTF-8') ?>/js/visitorLogger.js?v=<?= htmlspecialchars(BW_VERSION, ENT_QUOTES, 'UTF-8') ?>"
    data-analytics-base="<?= htmlspecialchars($bwPackageBase, ENT_QUOTES, 'UTF-8') ?>"></script>