<?php
// File: /index.php
define('BW_VERSION', '1.00.064');

$domain = $_SERVER['HTTP_HOST'] ?? 'unknown';
$logsDir = __DIR__ . '/logs';

$uniqueFile = $logsDir . '/unique_visitors.json';
$visitsFile = $logsDir . '/visits.log';

$uniqueRows = [];
$visitRows = [];

/* ---------------- UNIQUE VISITORS ---------------- */

if (file_exists($uniqueFile)) {
    $json = json_decode(file_get_contents($uniqueFile), true);
    if (is_array($json)) {
        foreach ($json as $ip => $r) {
            $uniqueRows[] = [
                'ip' => $r['ip'] ?? $ip,
                'firstSeen' => $r['firstSeen'] ?? '',
                'lastSeen' => $r['lastSeen'] ?? '',
                'totalVisits' => $r['totalVisits'] ?? 0,
                'lastSource' => $r['lastSource'] ?? ''
            ];
        }
    }
}

/* ---------------- VISITS LOG ---------------- */

if (file_exists($visitsFile)) {
    $lines = file($visitsFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $l) {
        $r = json_decode($l, true);
        if (!$r)
            continue;

        $visitRows[] = [
            'ts' => $r['ts'] ?? '',
            'ip' => $r['ip'] ?? '',
            'path' => $r['path'] ?? '',
            'source' => $r['source'] ?? '',
            'ua' => $r['ua'] ?? ''
        ];
    }
}

usort($uniqueRows, static function ($a, $b) {
    return strcmp($b['lastSeen'] ?? '', $a['lastSeen'] ?? '');
});

usort($visitRows, static function ($a, $b) {
    return strcmp($b['ts'] ?? '', $a['ts'] ?? '');
});

$recentUniqueIps = array_map(
    static function ($row) {
        return $row['ip'];
    },
    array_values(
        array_filter($uniqueRows, static function ($row) {
            return !empty($row['ip']);
        })
    )
);
?>
<!DOCTYPE html>
<html>

<head>
    <meta charset="UTF-8">
    <title>analytics</title>
    <script src="bwpinmap/js/pinmap.js?v=<?php echo BW_VERSION; ?>"></script>
    <style>
        body {
            margin: 0;
            padding: 16px;
            font-family: Arial;
            background: #eee;
        }

        h1,
        h2 {
            margin: 4px 0
        }

        .meta {
            font-size: 13px;
            color: #444;
            margin-bottom: 10px
        }

        .section {
            margin-bottom: 20px
        }

        .tableWrap {
            max-height: 260px;
            overflow-y: auto;
            border: 1px solid #999;
            background: #fff;
        }

        th {
            background: #ddd;
            position: sticky;
            top: 0;
            z-index: 2;
        }

        table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12px;
        }

        th,
        td {
            border: 1px solid #999;
            padding: 4px 6px;
            text-align: left;
        }

        th {
            background: #ddd
        }

        button {
            font-size: 11px;
            margin-top: 6px
        }

        .extra {
            color: #004
        }

        .mapSection {
            margin-bottom: 20px;
            border: 1px solid #999;
            background: #fff;
            padding: 10px;
        }

        #analyticsMapMount {
            width: 100%;
            min-width: 420px;
            min-height: 320px;
            height: 460px;
            border: 1px solid #999;
            background: #f7f7f7;
            box-sizing: border-box;
            display: flex;
            justify-content: center;
            align-items: center;
            resize: both;
            overflow: hidden;
        }

        .analyticsMapControls {
            margin-top: 10px;
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
            align-items: center;
        }

        .analyticsMapControls .mapViewBtn {
            min-width: 88px;
        }

        .analyticsMapControls input {
            width: 80px;
        }

        #mapStatusLabel {
            font-size: 12px;
            color: #333;
            margin-left: 6px;
            white-space: nowrap;
        }

        .mapHeaderRow {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px
        }

        .mapHeaderRow h2 {
            margin: 0
        }

        .mapHeaderLinkBtn {
            background: none;
            border: none;
            padding: 0;
            margin: 0;
            color: #06c;
            text-decoration: underline;
            cursor: pointer;
            font-size: 12px
        }

        .mapHeaderRight {
            display: flex;
            align-items: center;
            gap: 10px
        }

        #mapClickReadout {
            font-size: 12px;
            color: #333;
            white-space: nowrap
        }

        .ipCol {
            width: 110px;
            max-width: 110px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .extra {
            color: #004;
            min-width: 220px;
        }

        .mapHeaderLeft {
            display: flex;
            align-items: center;
            gap: 10px;
        }

        .mapMarkerStatus {
            font-size: 12px;
            white-space: nowrap;
            color: #666;
        }

        .mapMarkerStatus.is-loading {
            color: #9a6700;
        }

        .mapMarkerStatus.is-success {
            color: #0a6b2c;
        }

        .mapMarkerStatus.is-error {
            color: #b00020;
        }

        .mapDots::after {
            content: "";
            display: inline-block;
            width: 1.4em;
            text-align: left;
            animation: mapDotsSteps 1.2s steps(4, end) infinite;
        }

        @keyframes mapDotsSteps {
            0% {
                content: "";
            }

            25% {
                content: ".";
            }

            50% {
                content: "..";
            }

            75% {
                content: "...";
            }

            100% {
                content: "";
            }
        }
    </style>
</head>

<body>

    <h1>
        <?php
        $scriptDir = trim(dirname($_SERVER['SCRIPT_NAME'] ?? ''), '/\\');
        echo htmlspecialchars($scriptDir ? $scriptDir . '/index.php' : 'index.php');
        ?>
    </h1>
    <div class="meta">Domain: <b><?php echo htmlspecialchars($domain); ?></b></div>

    <div class="section mapSection">
        <div class="mapHeaderRow">
            <div class="mapHeaderLeft">
                <h2>Visitor Map</h2>
                <span id="mapMarkerStatus" class="mapMarkerStatus is-loading">Loading map markers<span
                        class="mapDots"></span></span>
            </div>
            <div class="mapHeaderRight">
                <span id="mapClickReadout">x: -- y: -- | lat: -- lng: --</span>
                <button type="button" id="mapShowCalibrationBtn" class="mapHeaderLinkBtn">Show Calibration: Off</button>
            </div>
        </div>
        <div id="analyticsMapMount"></div>

        <div class="analyticsMapControls">
            <label for="visitorLoadCount">Load:</label>
            <input type="number" id="visitorLoadCount" min="1" max="500" value="10">
            <select id="visitorLoadMode">
                <option value="ips" selected>recent unique visitors</option>
                <option value="locations">unique locations</option>
            </select>
            <button type="button" onclick="loadVisitorMap()">Load</button>
            <button type="button" onclick="refreshVisitorMap()">Refresh</button>
            <button type="button" id="mapZoomInBtn" class="mapViewBtn">Zoom In</button>
            <button type="button" id="mapZoomOutBtn" class="mapViewBtn">Zoom Out</button>
            <button type="button" id="mapResetViewBtn" class="mapViewBtn">Reset View</button>
            <button type="button" id="mapUsOnlyBtn" class="mapViewBtn">US Only: Off</button>
            <span id="mapStatusLabel"></span>
        </div>

        <div class="loadedIpsSection">
            <h3 id="loadedIpsHeading">Loaded IPs (0)</h3>
            <div class="tableWrap">
                <table>
                    <thead>
                        <tr>
                            <th data-sort="number">#</th>
                            <th data-sort="text" class="ipCol">IP</th>
                            <th data-sort="text">City</th>
                            <th data-sort="text">Region</th>
                            <th data-sort="text">Country</th>
                            <th data-sort="number">Latitude</th>
                            <th data-sort="number">Longitude</th>
                            <th data-sort="text">On Map</th>
                            <th data-sort="number">Total Visits</th>
                        </tr>
                    </thead>
                    <tbody id="loadedIpsBody"></tbody>
                </table>
            </div>
        </div>
    </div>

    <div class="section">
        <h2>unique_visitors.json (<?php echo count($uniqueRows); ?>)</h2>

        <div class="tableWrap" id="uniqueWrap">
            <table>
                <thead>
                    <tr>
                        <th data-sort="text" class="ipCol">IP</th>
                        <th data-sort="date">First Seen</th>
                        <th data-sort="date">Last Seen</th>
                        <th data-sort="number">Total</th>
                        <th data-sort="text">Last Source</th>
                        <th data-sort="none">Action</th>
                        <th data-sort="text">Extra</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($uniqueRows as $r): ?>
                        <tr>
                            <td class="ipCol"><?php echo htmlspecialchars($r['ip']); ?></td>
                            <td data-ts="<?php echo $r['firstSeen']; ?>"><?php echo $r['firstSeen']; ?></td>
                            <td data-ts="<?php echo $r['lastSeen']; ?>"><?php echo $r['lastSeen']; ?></td>
                            <td><?php echo $r['totalVisits']; ?></td>
                            <td><?php echo htmlspecialchars($r['lastSource']); ?></td>
                            <td><button onclick="lookupIP(this,'<?php echo $r['ip']; ?>')">Lookup</button></td>
                            <td class="extra"></td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>

        <button onclick="showAll('uniqueWrap')">Show All</button>
    </div>

    <div class="section">
        <h2>visits.log (<?php echo count($visitRows); ?>)</h2>

        <div class="tableWrap" id="visitsWrap">
            <table>
                <thead>
                    <tr>
                        <th data-sort="date">Timestamp</th>
                        <th data-sort="text" class="ipCol">IP</th>
                        <th data-sort="text">Path</th>
                        <th data-sort="text">Source</th>
                        <th data-sort="text">User Agent</th>
                        <th data-sort="none">Action</th>
                        <th data-sort="text">Extra</th>
                    </tr>
                </thead>
                <tbody>
                    <?php foreach ($visitRows as $r): ?>
                        <tr>
                            <td data-ts="<?php echo $r['ts']; ?>"><?php echo $r['ts']; ?></td>
                            <td class="ipCol"><?php echo htmlspecialchars($r['ip']); ?></td>
                            <td><?php echo htmlspecialchars($r['path']); ?></td>
                            <td><?php echo htmlspecialchars($r['source']); ?></td>
                            <td><?php echo htmlspecialchars(substr($r['ua'], 0, 60)); ?></td>
                            <td><button onclick="lookupIP(this,'<?php echo $r['ip']; ?>')">Lookup</button></td>
                            <td class="extra"></td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>

        <button onclick="showAll('visitsWrap')">Show All</button>
    </div>

    <script>
        let analyticsUsOnly = false;
        let analyticsShowCalibration = false;
        let analyticsMapInstance = null;
        function setMapStatus(message, color = "#333") {
            const label = document.getElementById("mapStatusLabel");
            if (!label) return;
            label.textContent = message;
            label.style.color = color;
        }
        function setMapMarkerStatus(message, state = "") {
            const el = document.getElementById("mapMarkerStatus");
            if (!el) return;
            el.className = "mapMarkerStatus" + (state ? " is-" + state : "");
            el.innerHTML = message + (state === "loading" ? '<span class="mapDots"></span>' : "");
        }
        function saveMapUiSettings() {
            const countInput = document.getElementById("visitorLoadCount");
            const modeSelect = document.getElementById("visitorLoadMode");

            localStorage.setItem("analyticsMap.loadCount", countInput ? countInput.value : "10");
            localStorage.setItem("analyticsMap.loadMode", modeSelect ? modeSelect.value : "ips");
            localStorage.setItem("analyticsMap.usOnly", analyticsUsOnly ? "1" : "0");
            localStorage.setItem("analyticsMap.showCalibration", analyticsShowCalibration ? "1" : "0");
        }

        function makeTablesSortable() {
            document.querySelectorAll(".tableWrap table").forEach(function (table) {
                const headers = table.querySelectorAll("th[data-sort]");
                headers.forEach(function (th, colIndex) {
                    if (th.dataset.sort === "none") return;
                    th.style.cursor = "pointer";
                    th.addEventListener("click", function () {
                        const tbody = table.querySelector("tbody") || table;
                        const rows = Array.from(tbody.querySelectorAll("tr"));
                        const type = th.dataset.sort;
                        const asc = th.dataset.dir !== "asc";

                        headers.forEach(h => delete h.dataset.dir);
                        th.dataset.dir = asc ? "asc" : "desc";

                        rows.sort(function (a, b) {
                            const aText = (a.children[colIndex]?.innerText || "").trim();
                            const bText = (b.children[colIndex]?.innerText || "").trim();

                            if (type === "number") {
                                const aNum = parseFloat(aText) || 0;
                                const bNum = parseFloat(bText) || 0;
                                return asc ? aNum - bNum : bNum - aNum;
                            }

                            if (type === "date") {
                                const aDate = new Date(a.children[colIndex]?.getAttribute("data-ts") || aText).getTime() || 0;
                                const bDate = new Date(b.children[colIndex]?.getAttribute("data-ts") || bText).getTime() || 0;
                                return asc ? aDate - bDate : bDate - aDate;
                            }

                            return asc
                                ? aText.localeCompare(bText, undefined, { numeric: true, sensitivity: "base" })
                                : bText.localeCompare(aText, undefined, { numeric: true, sensitivity: "base" });
                        });

                        rows.forEach(row => tbody.appendChild(row));
                    });
                });
            });
        }

        function loadMapUiSettings() {
            const countInput = document.getElementById("visitorLoadCount");
            const modeSelect = document.getElementById("visitorLoadMode");

            const savedCount = localStorage.getItem("analyticsMap.loadCount");
            const savedMode = localStorage.getItem("analyticsMap.loadMode");
            const savedUsOnly = localStorage.getItem("analyticsMap.usOnly");
            const savedShowCalibration = localStorage.getItem("analyticsMap.showCalibration");

            if (countInput && savedCount !== null) {
                countInput.value = savedCount;
            }

            if (modeSelect && (savedMode === "ips" || savedMode === "locations")) {
                modeSelect.value = savedMode;
            }

            analyticsUsOnly = savedUsOnly === "1";
            analyticsShowCalibration = savedShowCalibration === "1";
        }
        const recentUniqueIps = <?php echo json_encode($recentUniqueIps, JSON_UNESCAPED_SLASHES); ?>;
        const visitMetaByIp = {};
        const cachedLocationByIp = {};
        recentUniqueIps.forEach((ip, i) => {
            const row = <?php echo json_encode($uniqueRows, JSON_UNESCAPED_SLASHES); ?>.find(r => r.ip === ip);
            visitMetaByIp[ip] = row ? Number(row.totalVisits || 0) : 0;
        });

        function getVisitColor(totalVisits, fullRedAt = 150) {
            const n = Math.max(0, Number(totalVisits) || 0);
            if (n <= 5) return "#2f6bff";
            if (n <= 20) return "#ffd84d";
            if (n <= 60) return "#ff9f43";
            if (n >= fullRedAt) return "#ff0000";
            return "#ff5a36";
        }

        function renderLoadedIpsTable(loadedRows) {
            const body = document.getElementById("loadedIpsBody");
            const heading = document.getElementById("loadedIpsHeading");
            if (!body || !heading) return;

            heading.textContent = "Loaded IPs (" + loadedRows.length + ")";
            body.innerHTML = "";

            loadedRows.forEach((row, index) => {
                const tr = document.createElement("tr");
                tr.innerHTML =
                    "<td>" + row.pinNumber + "</td>" +
                    "<td class='ipCol'>" + row.ip + "</td>" +
                    "<td>" + row.city + "</td>" +
                    "<td>" + row.region + "</td>" +
                    "<td>" + row.country + "</td>" +
                    "<td>" + row.latitude + "</td>" +
                    "<td>" + row.longitude + "</td>" +
                    "<td>" + row.onMap + "</td>" +
                    "<td>" + row.totalVisits + "</td>";
                body.appendChild(tr);
            });
        }
        function isRoughlyUSLatLng(lat, lng) {
            if (typeof lat !== "number" || typeof lng !== "number") return false;
            return lat >= 24 && lat <= 50 && lng >= -128 && lng <= -64;
        }
        function makeLocationKey(result) {
            return [
                String(result.city || "").trim().toLowerCase(),
                String(result.region || "").trim().toLowerCase(),
                String(result.country || "").trim().toLowerCase()
            ].join("|");
        }
        function loadVisitorMap() {
            console.log("in load visitor map");
            const modeSelect = document.getElementById("visitorLoadMode");
            const loadMode = modeSelect ? modeSelect.value : "ips";
            const mount = document.getElementById("analyticsMapMount");
            const countInput = document.getElementById("visitorLoadCount");
            const loadCount = Math.max(1, parseInt(countInput?.value || "10", 10) || 10);

            if (!mount || typeof contentMapView !== "function") return;
            saveMapUiSettings();
            setMapStatus("Loading...");
            setMapMarkerStatus("Loading map markers", "loading");
            const ipsToLoad = loadMode === "ips"
                ? recentUniqueIps.slice(0, loadCount)
                : recentUniqueIps.slice(0, recentUniqueIps.length);

            console.log("recentUniqueIps:", recentUniqueIps);
            console.log("ipsToLoad:", ipsToLoad);

            fetch("inc/ipLookup.php", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    ips: ipsToLoad
                })
            })
                .then(r => {
                    console.log("ipLookup status:", r.status);
                    return r.json();
                })
                .then(d => {
                    const visitorPins = [];
                    const loadedRows = [];
                    let pinNumber = 0;

                    if (d && d.results) {
                        const locationMap = {};

                        Object.keys(d.results).forEach(ip => {
                            const result = d.results[ip];
                            if (!result || !result.success) return;
                            if (typeof result.latitude !== "number" || typeof result.longitude !== "number") return;
                            if (analyticsUsOnly && !isRoughlyUSLatLng(result.latitude, result.longitude)) return;

                            cachedLocationByIp[ip] = result;

                            const parts = [
                                result.city || "",
                                result.region || "",
                                result.country || ""
                            ].filter(Boolean).join(", ");

                            const totalVisits = visitMetaByIp[ip] || 0;

                            if (loadMode === "ips") {
                                if (pinNumber >= loadCount) return;
                                pinNumber++;
                                visitorPins.push({
                                    lat: result.latitude,
                                    lng: result.longitude,
                                    title: "#" + pinNumber + " - " + ip,
                                    text: (parts || "unknown location") + " | visits: " + totalVisits,
                                    pinColor: getVisitColor(totalVisits, 150),
                                    totalVisits: totalVisits,
                                    pinNumber: pinNumber
                                });
                                loadedRows.push({
                                    pinNumber: pinNumber,
                                    ip: ip,
                                    city: result.city || "",
                                    region: result.region || "",
                                    country: result.country || "",
                                    latitude: result.latitude,
                                    longitude: result.longitude,
                                    onMap: String(result.country || "").toLowerCase() === "united states" ? "yes" : "no",
                                    totalVisits: totalVisits
                                });
                                return;
                            }

                            const key = makeLocationKey(result);
                            if (!locationMap[key]) {
                                locationMap[key] = {
                                    lat: result.latitude,
                                    lng: result.longitude,
                                    city: result.city || "",
                                    region: result.region || "",
                                    country: result.country || "",
                                    location: parts || "unknown location",
                                    uniqueIps: 0,
                                    totalVisits: 0
                                };
                            }
                            locationMap[key].uniqueIps++;
                            locationMap[key].totalVisits += totalVisits;
                        });

                        if (loadMode === "locations") {
                            Object.values(locationMap)
                                .sort((a, b) => b.uniqueIps - a.uniqueIps)
                                .slice(0, loadCount)
                                .forEach(loc => {
                                    pinNumber++;
                                    visitorPins.push({
                                        lat: loc.lat,
                                        lng: loc.lng,
                                        title: "#" + pinNumber + " - " + loc.location,
                                        text: "unique ips: " + loc.uniqueIps + " | visits: " + loc.totalVisits,
                                        pinColor: getVisitColor(loc.totalVisits, 150),
                                        totalVisits: loc.totalVisits,
                                        pinNumber: pinNumber
                                    });
                                    loadedRows.push({
                                        pinNumber: pinNumber,
                                        ip: loc.uniqueIps + " ips",
                                        city: loc.city || "",
                                        region: loc.region || "",
                                        country: loc.country || "",
                                        latitude: loc.lat,
                                        longitude: loc.lng,
                                        onMap: String(loc.country || "").toLowerCase() === "united states" ? "yes" : "no",
                                        totalVisits: loc.totalVisits
                                    });
                                });
                        }
                    }
                    renderLoadedIpsTable(loadedRows);
                    console.log("visitorPins:", visitorPins);

                    if (!analyticsMapInstance) {
                        analyticsMapInstance = contentMapView({
                            targetWidth: "100%",
                            targetHeight: "100%",
                            mode: "48states",
                            mapKey: "48states",
                            mapSrc: "bwpinmap/data/maps/48states/48states.svg",
                            showCalibrationPoints: analyticsShowCalibration,
                            skipRemoteSetup: false,
                            onRenderComplete: function () {
                                setMapMarkerStatus(
                                    loadMode === "locations"
                                        ? "Loaded " + loadedRows.length + " map locations"
                                        : "Loaded " + loadedRows.length + " map markers",
                                    "success"
                                );
                            },
                            data: visitorPins
                        });
                        analyticsMapInstance.classList.add("analyticsMapCanvas");
                        mount.innerHTML = "";
                        mount.appendChild(analyticsMapInstance);
                        bindAnalyticsMapButtons();
                    } else {
                        analyticsMapInstance.updateData(visitorPins, function () {
                            setMapMarkerStatus(
                                loadMode === "locations"
                                    ? "Loaded " + loadedRows.length + " map locations"
                                    : "Loaded " + loadedRows.length + " map markers",
                                "success"
                            );
                        });
                    }

                    setMapStatus(loadMode === "locations"
                        ? "Loaded " + loadedRows.length + " locations"
                        : "Loaded " + loadedRows.length + " IPs");
                })
                .catch(err => {
                    console.error("visitor map load failed:", err);
                    renderLoadedIpsTable([]);
                    setMapMarkerStatus("Map marker load failed", "error");

                    if (!analyticsMapInstance) {
                        analyticsMapInstance = contentMapView({
                            targetWidth: "100%",
                            targetHeight: "100%",
                            mode: "48states",
                            mapKey: "48states",
                            mapSrc: "bwpinmap/data/maps/48states/48states.svg",
                            showCalibrationPoints: analyticsShowCalibration,
                            data: []
                        });
                        analyticsMapInstance.classList.add("analyticsMapCanvas");
                        mount.innerHTML = "";
                        mount.appendChild(analyticsMapInstance);
                        bindAnalyticsMapButtons();
                    } else {
                        analyticsMapInstance.updateData([]);
                    }

                    setMapStatus("Load failed");
                });
        }

        function refreshVisitorMap() {
            if (!confirm("Refresh the visitor map?")) return;
            loadVisitorMap();
        }

        function bindAnalyticsMapButtons() {
            const zoomInBtn = document.getElementById("mapZoomInBtn");
            const zoomOutBtn = document.getElementById("mapZoomOutBtn");
            const resetBtn = document.getElementById("mapResetViewBtn");

            if (zoomInBtn) {
                zoomInBtn.onclick = function () {
                    if (analyticsMapInstance && typeof analyticsMapInstance.zoomIn === "function") {
                        analyticsMapInstance.zoomIn();
                    }
                };
            }

            if (zoomOutBtn) {
                zoomOutBtn.onclick = function () {
                    if (analyticsMapInstance && typeof analyticsMapInstance.zoomOut === "function") {
                        analyticsMapInstance.zoomOut();
                    }
                };
            }

            if (resetBtn) {
                resetBtn.onclick = function () {
                    if (analyticsMapInstance && typeof analyticsMapInstance.resetView === "function") {
                        analyticsMapInstance.resetView();
                    }
                };
            }

            const usOnlyBtn = document.getElementById("mapUsOnlyBtn");

            if (usOnlyBtn) {
                usOnlyBtn.textContent = analyticsUsOnly ? "US Only: On" : "US Only: Off";
                usOnlyBtn.onclick = function () {
                    analyticsUsOnly = !analyticsUsOnly;
                    usOnlyBtn.textContent = analyticsUsOnly ? "US Only: On" : "US Only: Off";
                    saveMapUiSettings();
                    loadVisitorMap();
                };
            }

            const showCalibrationBtn = document.getElementById("mapShowCalibrationBtn");

            if (showCalibrationBtn) {
                showCalibrationBtn.textContent = analyticsShowCalibration ? "Show Calibration: On" : "Show Calibration: Off";
                showCalibrationBtn.onclick = function () {
                    analyticsShowCalibration = !analyticsShowCalibration;
                    showCalibrationBtn.textContent = analyticsShowCalibration ? "Show Calibration: On" : "Show Calibration: Off";
                    saveMapUiSettings();
                    loadVisitorMap();
                };
            }
        }

        function convertTimestamps() {
            document.querySelectorAll("[data-ts]").forEach(el => {
                const raw = el.getAttribute("data-ts");
                if (!raw) return;

                const d = new Date(raw);
                if (!isNaN(d)) {
                    el.innerText = d.toLocaleString();
                }
            });
        }

        function showAll(id) {
            document.getElementById(id).style.maxHeight = "none";
        }

        function lookupIP(btn, ip) {
            const row = btn.parentNode.parentNode;
            const cell = row.querySelector(".extra");
            cell.innerText = "loading...";

            fetch("inc/ipLookup.php?ip=" + encodeURIComponent(ip))
                .then(r => r.json())
                .then(d => {
                    const result = d && d.results && d.results[ip] ? d.results[ip] : null;

                    if (result && result.success) {
                        const parts = [
                            result.country || "",
                            result.region || "",
                            result.city || ""
                        ].filter(Boolean).join(", ");

                        const isp = result.isp || "";
                        cell.innerText = (parts || "unknown") + (isp ? (" | " + isp) : "");
                    } else if (result && result.error) {
                        cell.innerText = "lookup failed: " + result.error;
                        console.error("ipLookup failed:", result, d);
                    } else {
                        cell.innerText = "lookup failed";
                        console.error("ipLookup unexpected response:", d);
                    }
                })
                .catch(err => {
                    cell.innerText = "error";
                    console.error("ipLookup fetch error:", err, { ip: ip });
                });
        }


        const visitorLoadCountInput = document.getElementById("visitorLoadCount");
        const visitorLoadModeSelect = document.getElementById("visitorLoadMode");
        const mapUsOnlyBtn = document.getElementById("mapUsOnlyBtn");
        const mapShowCalibrationBtn = document.getElementById("mapShowCalibrationBtn");

        if (visitorLoadCountInput) {
            visitorLoadCountInput.addEventListener("change", saveMapUiSettings);
        }

        if (visitorLoadModeSelect) {
            visitorLoadModeSelect.addEventListener("change", saveMapUiSettings);
        }

        if (mapUsOnlyBtn) {
            mapUsOnlyBtn.textContent = analyticsUsOnly ? "US Only: On" : "US Only: Off";
        }

        if (mapShowCalibrationBtn) {
            mapShowCalibrationBtn.textContent = analyticsShowCalibration ? "Show Calibration: On" : "Show Calibration: Off";
        }

        window.addEventListener("bwMapClickReadout", function (e) {
            const el = document.getElementById("mapClickReadout");
            if (!el || !e.detail) return;
            el.textContent = "x: " + e.detail.x + " y: " + e.detail.y + " | lat: " + e.detail.lat + " lng: " + e.detail.lng;
        });

        loadMapUiSettings();
        makeTablesSortable();
        convertTimestamps();
        setMapStatus("");
        loadVisitorMap();
    </script>

</body>

</html>