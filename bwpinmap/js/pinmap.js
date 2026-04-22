/*
  File: /js/pinmap.js
  Single factory for ALL map views.
  - Accepts lat/lng OR x/y
  - Renders markers
  - Hover overlay supports text or preview modes
  - Supports per-map landmark calibration
  - User chooses a landmark, clicks map, assigns true XY for that landmark
  - Saved anchors are used to improve warp accuracy for that specific map
*/

(function(global) {
    function contentMapView(opts = {}) {
        const {
            targetWidth = null,
                targetHeight = null,
                mode = "us-full",
                mapKey = "us-full",
                overlayMode = "text", // "text" | "preview"
                layout = "flex",
                styles = {},
                mapStyles = {},
                markerStyles = {},
                overlayStyles = {},
                overlayTitleStyles = {},
                overlayTextStyles = {},
                overlayImageStyles = {},
                className = "",
                mapSrc = "data/maps/48states/48states.svg",
                data = [],
                onMarkerClick = null,
                onRenderComplete = null,
                skipRemoteSetup = false,
                // New calibration options
                enableCalibration = false,
                showCalibrationPanel = false,
                showCalibrationPoints = false,
                landmarkSet = [],
                onAnchorsChange = null
        } = opts;

        const container = document.createElement("div");
        container.className = className;
        container.style.position = "relative";
        Object.assign(container.style, styles);
        if (targetWidth !== null) {
            container.style.width = typeof targetWidth === "number" ? `${targetWidth}px` : String(targetWidth);
        }
        if (targetHeight !== null) {
            container.style.height = typeof targetHeight === "number" ? `${targetHeight}px` : String(targetHeight);
        }

        if (layout === "flex") {
            container.style.display = "flex";
            container.style.gap = "12px";
            container.style.alignItems = "flex-start";
            container.style.flexWrap = "wrap";
        }

        const mapWrap = document.createElement("div");
        mapWrap.style.position = "relative";
        mapWrap.style.flex = "1 1 700px";
        mapWrap.style.minWidth = "280px";
        mapWrap.style.width = "100%";
        mapWrap.style.height = "100%";
        mapWrap.style.overflow = "hidden";
        mapWrap.style.display = "flex";
        mapWrap.style.alignItems = "center";
        mapWrap.style.justifyContent = "center";

        const sidePanel = document.createElement("div");
        sidePanel.style.flex = "0 0 280px";
        sidePanel.style.minWidth = "240px";
        sidePanel.style.background = "#171717";
        sidePanel.style.color = "#e8e8e8";
        sidePanel.style.border = "1px solid #333";
        sidePanel.style.borderRadius = "8px";
        sidePanel.style.padding = "12px";
        sidePanel.style.fontFamily = "Arial, sans-serif";
        sidePanel.style.fontSize = "14px";
        sidePanel.style.lineHeight = "1.35";

        /* ---------- OVERLAY ---------- */
        const overlay = document.createElement("div");
        overlay.style.position = "absolute";
        overlay.style.pointerEvents = "none";
        overlay.style.display = "none";
        overlay.style.zIndex = "30";
        Object.assign(overlay.style, overlayStyles);
        mapWrap.appendChild(overlay);

        function showOverlay(item, x, y) {
            overlay.innerHTML = "";
            overlay.style.left = `${x}px`;
            overlay.style.top = `${y}px`;
            overlay.style.display = "block";

            if (overlayMode === "preview" && item.image) {
                const img = document.createElement("img");
                img.src = item.image;
                Object.assign(img.style, overlayImageStyles);
                overlay.appendChild(img);
            }

            if (item.title) {
                const title = document.createElement("div");
                title.textContent = item.title;
                Object.assign(title.style, overlayTitleStyles);
                overlay.appendChild(title);
            }

            if (item.text) {
                const text = document.createElement("div");
                text.textContent = item.text;
                Object.assign(text.style, overlayTextStyles);
                overlay.appendChild(text);
            }
        }

        function hideOverlay() {
            overlay.style.display = "none";
        }

        const regions = {
            "us-full": {
                latMin: 24.5,
                latMax: 49.5,
                lngMin: -125,
                lngMax: -66.5
            }
        };

        const region = regions[mode] || regions["us-full"];

        function convertLatLng(lat, lng, viewBox) {
            const x =
                viewBox.x +
                ((lng - region.lngMin) / (region.lngMax - region.lngMin)) * viewBox.width;

            const y =
                viewBox.y +
                viewBox.height -
                ((lat - region.latMin) / (region.latMax - region.latMin)) * viewBox.height;

            return {
                x,
                y
            };
        }

        function invertFlatXYToLatLng(x, y, viewBox) {
            const lng =
                region.lngMin + ((x - viewBox.x) / viewBox.width) * (region.lngMax - region.lngMin);

            const lat =
                region.latMin +
                ((viewBox.y + viewBox.height - y) / viewBox.height) * (region.latMax - region.latMin);

            return {
                lat,
                lng
            };
        }

        function getDefaultLandmarkSet() {
            return [{
                    id: "four-corners",
                    title: "Four Corners",
                    lat: 36.998976,
                    lng: -109.045172
                },
                {
                    id: "seattle",
                    title: "Seattle",
                    lat: 47.6062,
                    lng: -122.3321
                },
                {
                    id: "los-angeles",
                    title: "Los Angeles",
                    lat: 34.0522,
                    lng: -118.2437
                },
                {
                    id: "dallas",
                    title: "Dallas",
                    lat: 32.7767,
                    lng: -96.7970
                },
                {
                    id: "new-york-city",
                    title: "New York City",
                    lat: 40.7128,
                    lng: -74.0060
                },
                {
                    id: "miami",
                    title: "Miami",
                    lat: 25.7617,
                    lng: -80.1918
                }
            ];
        }

        let landmarks = Array.isArray(landmarkSet) ? landmarkSet.slice() : [];

        function normalizeLandmark(lm) {
            return {
                id: String(lm.id || lm.title || `${lm.lat},${lm.lng}`),
                title: String(lm.title || lm.id || "Untitled landmark"),
                lat: Number(lm.lat),
                lng: Number(lm.lng)
            };
        }

        let normalizedLandmarks = landmarks
            .filter(lm => typeof lm.lat === "number" && typeof lm.lng === "number")
            .map(normalizeLandmark);

        let assignedAnchors = [];
        const LOAD_POINTS_URL = `bwpinmap/api/loadCalibrationPoints.php?mapKey=${encodeURIComponent(mapKey)}`;
        const LANDMARKS_URL = `bwpinmap/data/maps/${encodeURIComponent(mapKey)}/landmarks_${encodeURIComponent(mapKey)}.json`;

        async function loadAnchorsFromServer() {
            try {
                console.log("[contentMapView] loadAnchorsFromServer start");
                console.log("[contentMapView] mapKey:", mapKey);
                console.log("[contentMapView] url:", LOAD_POINTS_URL);

                const response = await fetch(LOAD_POINTS_URL, {
                    method: "GET",
                    cache: "no-store"
                });


                console.log("[contentMapView] response status:", response.status);

                const result = await response.json();

                console.log("[contentMapView] response json:", result);

                if (
                    response.ok &&
                    result &&
                    result.status === "success" &&
                    Array.isArray(result.points)
                ) {
                    assignedAnchors = result.points;
                    console.log("[contentMapView] loaded points count:", result.points.length);
                    warpModel = buildWarpModel();
                    //redrawMap();
                    setStatus(`Loaded ${assignedAnchors.length} calibration points.`);
                    return;
                }

                setStatus(
                    (result && result.message) ? result.message : "Failed to load calibration points."
                );
            } catch (error) {
                console.log("[contentMapView] loadAnchorsFromServer error:", error);
                setStatus("Failed to load calibration points.");
            }
        }

        async function loadLandmarksFromServer() {
            try {
                console.log("[contentMapView] loadLandmarksFromServer start");
                console.log("[contentMapView] landmarks url:", LANDMARKS_URL);

                const response = await fetch(LANDMARKS_URL, {
                    method: "GET",
                    cache: "no-store"
                });

                console.log("[contentMapView] landmarks response status:", response.status);

                const result = await response.json();
                console.log("[contentMapView] landmarks response json:", result);

                if (response.ok && Array.isArray(result)) {
                    landmarks = result.slice();
                    normalizedLandmarks = landmarks
                        .filter(lm => typeof lm.lat === "number" && typeof lm.lng === "number")
                        .map(normalizeLandmark);

                    if (
                        selectedLandmarkId &&
                        !normalizedLandmarks.some(lm => lm.id === selectedLandmarkId)
                    ) {
                        selectedLandmarkId = "";
                    }

                    rebuildLandmarkSelectOptions();
                    //redrawMap();
                    setStatus(`Loaded ${normalizedLandmarks.length} landmarks.`);
                    return;
                }

                setStatus("Failed to load landmarks.");
            } catch (error) {
                console.log("[contentMapView] loadLandmarksFromServer error:", error);
                setStatus("Failed to load landmarks.");
            }
        }

        function upsertAnchor(anchor) {
            const idx = assignedAnchors.findIndex(a => a.id === anchor.id);
            if (idx >= 0) {
                assignedAnchors[idx] = anchor;
            } else {
                assignedAnchors.push(anchor);
            }
        }

        function removeAnchorById(id) {
            assignedAnchors = assignedAnchors.filter(a => a.id !== id);
        }

        function orient2d(a, b, c) {
            return ((b.lng - a.lng) * (c.lat - a.lat)) - ((b.lat - a.lat) * (c.lng - a.lng));
        }

        function triangleAreaAbs(a, b, c) {
            return Math.abs(orient2d(a, b, c));
        }

        function barycentricWeightsLatLng(point, tri) {
            const [a, b, c] = tri;

            const det =
                ((b.lng - c.lng) * (a.lat - c.lat)) +
                ((c.lat - b.lat) * (a.lng - c.lng));

            if (Math.abs(det) < 1e-12) return null;

            const w1 =
                (((b.lng - c.lng) * (point.lat - c.lat)) +
                    ((c.lat - b.lat) * (point.lng - c.lng))) / det;

            const w2 =
                (((c.lng - a.lng) * (point.lat - c.lat)) +
                    ((a.lat - c.lat) * (point.lng - c.lng))) / det;

            const w3 = 1 - w1 - w2;

            return {
                w1,
                w2,
                w3
            };
        }

        function barycentricWeightsXY(point, tri) {
            const [a, b, c] = tri;

            const det =
                ((b.y - c.y) * (a.x - c.x)) +
                ((c.x - b.x) * (a.y - c.y));

            if (Math.abs(det) < 1e-12) return null;

            const w1 =
                (((b.y - c.y) * (point.x - c.x)) +
                    ((c.x - b.x) * (point.y - c.y))) / det;

            const w2 =
                (((c.y - a.y) * (point.x - c.x)) +
                    ((a.x - c.x) * (point.y - c.y))) / det;

            const w3 = 1 - w1 - w2;

            return {
                w1,
                w2,
                w3
            };
        }

        function pointInTriangleByWeights(weights, epsilon = 1e-7) {
            if (!weights) return false;
            return (
                weights.w1 >= -epsilon &&
                weights.w2 >= -epsilon &&
                weights.w3 >= -epsilon &&
                weights.w1 <= 1 + epsilon &&
                weights.w2 <= 1 + epsilon &&
                weights.w3 <= 1 + epsilon
            );
        }

        function triangleCentroidLatLng(tri) {
            return {
                lat: (tri[0].lat + tri[1].lat + tri[2].lat) / 3,
                lng: (tri[0].lng + tri[1].lng + tri[2].lng) / 3
            };
        }

        function buildAllTriangles(anchors) {
            const triangles = [];

            for (let i = 0; i < anchors.length - 2; i++) {
                for (let j = i + 1; j < anchors.length - 1; j++) {
                    for (let k = j + 1; k < anchors.length; k++) {
                        const tri = [anchors[i], anchors[j], anchors[k]];
                        if (triangleAreaAbs(tri[0], tri[1], tri[2]) < 1e-10) continue;
                        triangles.push(tri);
                    }
                }
            }

            return triangles;
        }

        function findNearestAnchor(lat, lng, anchors) {
            let nearestAnchor = null;
            let nearestDistance = Infinity;

            anchors.forEach((anchor) => {
                const dLat = Number(anchor.lat) - Number(lat);
                const dLng = Number(anchor.lng) - Number(lng);
                const distance = Math.sqrt((dLat * dLat) + (dLng * dLng));

                if (distance < nearestDistance) {
                    nearestDistance = distance;
                    nearestAnchor = anchor;
                }
            });

            return {
                anchor: nearestAnchor,
                distance: nearestDistance
            };
        }

        function chooseTriangleForLatLng(point, triangles) {
            if (!triangles.length) return null;

            let containing = null;
            let containingArea = Infinity;

            for (const tri of triangles) {
                const weights = barycentricWeightsLatLng(point, tri);
                if (pointInTriangleByWeights(weights)) {
                    const area = triangleAreaAbs(tri[0], tri[1], tri[2]);
                    if (area < containingArea) {
                        containingArea = area;
                        containing = tri;
                    }
                }
            }

            if (containing) return containing;

            let best = null;
            let bestScore = Infinity;

            for (const tri of triangles) {
                const centroid = triangleCentroidLatLng(tri);
                const dLat = centroid.lat - point.lat;
                const dLng = centroid.lng - point.lng;
                const centroidDistSq = (dLat * dLat) + (dLng * dLng);

                const weights = barycentricWeightsLatLng(point, tri);
                if (!weights) continue;

                const outsidePenalty =
                    Math.max(0, -weights.w1) +
                    Math.max(0, -weights.w2) +
                    Math.max(0, -weights.w3);

                const score = centroidDistSq + (outsidePenalty * 1000);

                if (score < bestScore) {
                    bestScore = score;
                    best = tri;
                }
            }

            return best;
        }

        function buildWarpModel() {
            return {
                anchors: assignedAnchors.slice(),
                triangles: buildLocalTriangles(assignedAnchors, 8)
            };
        }

        let warpModel = buildWarpModel();

        function warpLatLngToXY(lat, lng, currentWarpModel, viewBox) {
            const SNAP_DISTANCE_DEGREES = 0.03;

            if (
                currentWarpModel &&
                Array.isArray(currentWarpModel.anchors) &&
                currentWarpModel.anchors.length
            ) {
                const nearest = findNearestAnchor(lat, lng, currentWarpModel.anchors);

                if (nearest.anchor && nearest.distance <= SNAP_DISTANCE_DEGREES) {
                    return {
                        x: nearest.anchor.x,
                        y: nearest.anchor.y
                    };
                }
            }

            if (
                !currentWarpModel ||
                currentWarpModel.anchors.length < 3 ||
                !currentWarpModel.triangles.length
            ) {
                return convertLatLng(lat, lng, viewBox);
            }

            const point = {
                lat,
                lng
            };
            const tri = chooseTriangleForLatLng(point, currentWarpModel.triangles);

            if (!tri) {
                return convertLatLng(lat, lng, viewBox);
            }

            const weights = barycentricWeightsLatLng(point, tri);

            if (!weights) {
                return convertLatLng(lat, lng, viewBox);
            }

            return {
                x: (weights.w1 * tri[0].x) + (weights.w2 * tri[1].x) + (weights.w3 * tri[2].x),
                y: (weights.w1 * tri[0].y) + (weights.w2 * tri[1].y) + (weights.w3 * tri[2].y)
            };
        }

        function inverseWarpXYToLatLng(x, y, currentWarpModel, viewBox) {
            if (
                !currentWarpModel ||
                currentWarpModel.anchors.length < 3 ||
                !currentWarpModel.triangles.length
            ) {
                return invertFlatXYToLatLng(x, y, viewBox);
            }

            let bestTri = null;
            let bestWeights = null;
            let bestScore = Infinity;

            for (const tri of currentWarpModel.triangles) {
                const xyTri = [{
                        x: tri[0].x,
                        y: tri[0].y
                    },
                    {
                        x: tri[1].x,
                        y: tri[1].y
                    },
                    {
                        x: tri[2].x,
                        y: tri[2].y
                    }
                ];

                const weights = barycentricWeightsXY({
                    x,
                    y
                }, xyTri);
                if (!weights) continue;

                const centroid = {
                    x: (xyTri[0].x + xyTri[1].x + xyTri[2].x) / 3,
                    y: (xyTri[0].y + xyTri[1].y + xyTri[2].y) / 3
                };

                const dx = centroid.x - x;
                const dy = centroid.y - y;

                const outsidePenalty =
                    Math.max(0, -weights.w1) +
                    Math.max(0, -weights.w2) +
                    Math.max(0, -weights.w3);

                const score = (dx * dx) + (dy * dy) + (outsidePenalty * 1000);

                if (score < bestScore) {
                    bestScore = score;
                    bestTri = tri;
                    bestWeights = weights;
                }
            }

            if (!bestTri || !bestWeights) {
                return invertFlatXYToLatLng(x, y, viewBox);
            }

            return {
                lat: (bestWeights.w1 * bestTri[0].lat) +
                    (bestWeights.w2 * bestTri[1].lat) +
                    (bestWeights.w3 * bestTri[2].lat),
                lng: (bestWeights.w1 * bestTri[0].lng) +
                    (bestWeights.w2 * bestTri[1].lng) +
                    (bestWeights.w3 * bestTri[2].lng)
            };
        }

        function createMarker(svg, item) {
            if (typeof item.x !== "number" || typeof item.y !== "number") return;

            const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            dot.setAttribute("cx", item.x);
            dot.setAttribute("cy", item.y);

            const r = typeof markerStyles.r === "number" ? markerStyles.r : 5;
            dot.setAttribute("r", r);

            Object.assign(dot.style, markerStyles);
            if (item.pinColor) dot.setAttribute("fill", item.pinColor);
            dot.style.cursor = "pointer";

            dot.addEventListener("mouseenter", (e) => {
                const rect = mapWrap.getBoundingClientRect();
                showOverlay(item, e.clientX - rect.left + 10, e.clientY - rect.top + 10);
            });

            dot.addEventListener("mouseleave", hideOverlay);

            if (onMarkerClick) {
                dot.addEventListener("click", () => onMarkerClick(item));
            }
            if (typeof item.pinNumber === "number") {
                const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
                label.setAttribute("x", item.x + 8);
                label.setAttribute("y", item.y - 8);
                label.setAttribute("font-size", "12");
                label.setAttribute("fill", "#111");
                label.setAttribute("stroke", "#fff");
                label.setAttribute("stroke-width", "0.4");
                label.setAttribute("paint-order", "stroke");
                label.textContent = String(item.pinNumber);
                svg.appendChild(label);
            }
            svg.appendChild(dot);
        }

        function createAnchorDot(svg, anchor, isSelected) {
            const group = document.createElementNS("http://www.w3.org/2000/svg", "g");

            let fillColor = isSelected ? "#ffd400" : "#1f8cff";

            if (showAnchorColor && typeof anchor.errorPx === "number") {
                if (anchor.errorPx >= 40) fillColor = "#ff2a2a";
                else if (anchor.errorPx >= 20) fillColor = "#ff9f1a";
                else if (anchor.errorPx >= 10) fillColor = "#ffd400";
                else fillColor = "#31c46d";
            }

            const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            dot.setAttribute("cx", anchor.x);
            dot.setAttribute("cy", anchor.y);
            dot.setAttribute("r", isSelected ? "7" : "5");
            dot.setAttribute("fill", fillColor);
            dot.setAttribute("stroke", "#111");
            dot.setAttribute("stroke-width", "1.5");

            const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
            title.textContent = typeof anchor.errorPx === "number" ?
                `${anchor.title} (${anchor.lat.toFixed(4)}, ${anchor.lng.toFixed(4)}) | drift ${anchor.errorPx.toFixed(1)}px` :
                `${anchor.title} (${anchor.lat.toFixed(4)}, ${anchor.lng.toFixed(4)})`;

            group.appendChild(dot);
            group.appendChild(title);
            svg.appendChild(group);
        }

        function createAnchorLabel(svg, anchor) {
            const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
            text.setAttribute("x", anchor.x + 8);
            text.setAttribute("y", anchor.y - 8);
            text.setAttribute("font-size", "12");
            text.setAttribute("fill", "#111");
            text.setAttribute("stroke", "#fff");
            text.setAttribute("stroke-width", "0.4");
            text.setAttribute("paint-order", "stroke");
            text.textContent = anchor.title;
            svg.appendChild(text);
        }

        function createPredictedLandmarkDot(svg, item, isSelected) {
            const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            dot.setAttribute("cx", item.x);
            dot.setAttribute("cy", item.y);
            dot.setAttribute("r", isSelected ? "8" : "6");
            dot.setAttribute("fill", "none");
            dot.setAttribute("stroke", isSelected ? "#ff8800" : "#ffcc00");
            dot.setAttribute("stroke-width", "2");
            dot.setAttribute("stroke-dasharray", "4 3");

            const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
            title.textContent = `${item.title} predicted position`;
            dot.appendChild(title);

            svg.appendChild(dot);
        }
        let svg = null;
        let vb = null;
        let markerLayer = null;
        let anchorLayer = null;
        let showAnchorLabels = true;
        let uiStatus = null;
        let uiHover = null;
        let uiSelect = null;
        let uiAssignedList = null;
        let uiEditLandmarkBtn = null;
        let uiEditModal = null;
        let uiEditTitleInput = null;
        let uiEditLatInput = null;
        let uiEditLngInput = null;
        let uiNewLandmarkModal = null;
        let showAnchorColor = false;
        let uiNewIdInput = null;
        let uiNewTitleInput = null;
        let uiNewLatInput = null;
        let uiNewLngInput = null;
        let selectedLandmarkId = "";
        let viewScale = 1;
        let viewPanX = 0;
        let viewPanY = 0;
        let isDraggingMap = false;
        let dragStartX = 0;
        let dragStartY = 0;

        function applyViewTransform() {
            if (!svg) return;
            svg.style.transformOrigin = "center center";
            svg.style.transform = `translate(${viewPanX}px, ${viewPanY}px) scale(${viewScale})`;
            svg.style.cursor = viewScale > 1 ? (isDraggingMap ? "grabbing" : "grab") : "default";
        }

        function zoomIn() {
            viewScale = Math.min(4, Number((viewScale + 0.25).toFixed(2)));
            applyViewTransform();
        }

        function zoomOut() {
            viewScale = Math.max(1, Number((viewScale - 0.25).toFixed(2)));
            if (viewScale === 1) {
                viewPanX = 0;
                viewPanY = 0;
            }
            applyViewTransform();
        }

        function resetView() {
            viewScale = 1;
            viewPanX = 0;
            viewPanY = 0;
            isDraggingMap = false;
            applyViewTransform();
        }

        function beginMapDrag(clientX, clientY) {
            if (viewScale <= 1) return;
            isDraggingMap = true;
            dragStartX = clientX - viewPanX;
            dragStartY = clientY - viewPanY;
            applyViewTransform();
        }

        function continueMapDrag(clientX, clientY) {
            if (!isDraggingMap || viewScale <= 1) return;
            viewPanX = clientX - dragStartX;
            viewPanY = clientY - dragStartY;
            applyViewTransform();
        }

        function endMapDrag() {
            isDraggingMap = false;
            applyViewTransform();
        }

        function getAssignedAnchorIds() {
            return new Set(assignedAnchors.map(anchor => anchor.id));
        }

        function rebuildLandmarkSelectOptions() {
            if (!uiSelect) return;

            const assignedIds = getAssignedAnchorIds();
            const currentValue = selectedLandmarkId;

            uiSelect.innerHTML = "";
            const noneOpt = document.createElement("option");
            noneOpt.value = "";
            noneOpt.textContent = "-- None --";
            uiSelect.appendChild(noneOpt);
            normalizedLandmarks.forEach(lm => {
                const opt = document.createElement("option");
                opt.value = lm.id;
                opt.textContent = assignedIds.has(lm.id) ? `${lm.title} ✓` : lm.title;
                uiSelect.appendChild(opt);
            });

            uiSelect.value = currentValue;
        }

        function getSelectedLandmark() {
            return normalizedLandmarks.find(lm => lm.id === selectedLandmarkId) || null;
        }

        function buildLocalTriangles(anchors, neighborCount = 8) {
            const triangles = [];
            const seen = new Set();

            anchors.forEach((anchor) => {
                const neighbors = anchors
                    .filter(item => item.id !== anchor.id)
                    .map((item) => {
                        const dLat = Number(item.lat) - Number(anchor.lat);
                        const dLng = Number(item.lng) - Number(anchor.lng);
                        return {
                            anchor: item,
                            distanceSq: (dLat * dLat) + (dLng * dLng)
                        };
                    })
                    .sort((a, b) => a.distanceSq - b.distanceSq)
                    .slice(0, neighborCount)
                    .map(item => item.anchor);

                for (let i = 0; i < neighbors.length - 1; i++) {
                    for (let j = i + 1; j < neighbors.length; j++) {
                        const tri = [anchor, neighbors[i], neighbors[j]];
                        if (triangleAreaAbs(tri[0], tri[1], tri[2]) < 1e-10) continue;

                        const key = tri
                            .map(item => item.id)
                            .sort()
                            .join("|");

                        if (seen.has(key)) continue;
                        seen.add(key);
                        triangles.push(tri);
                    }
                }
            });

            return triangles;
        }

        function buildCalibrationPanel() {
            if (!showCalibrationPanel) return;

            const heading = document.createElement("div");
            heading.textContent = "Map Calibration";
            heading.style.fontWeight = "700";
            heading.style.fontSize = "18px";
            heading.style.marginBottom = "10px";
            sidePanel.appendChild(heading);

            const mapLabel = document.createElement("div");
            mapLabel.textContent = `Map Key: ${mapKey}`;
            mapLabel.style.marginBottom = "10px";
            mapLabel.style.color = "#bfbfbf";
            sidePanel.appendChild(mapLabel);

            const selectLabelRow = document.createElement("div");
            selectLabelRow.style.display = "flex";
            selectLabelRow.style.justifyContent = "space-between";
            selectLabelRow.style.alignItems = "center";
            selectLabelRow.style.marginBottom = "6px";

            const selectLabel = document.createElement("div");
            selectLabel.textContent = "Landmark";
            selectLabel.style.fontWeight = "700";

            const colorBtn = document.createElement("button");
            colorBtn.type = "button";
            colorBtn.textContent = "color";
            colorBtn.style.background = "none";
            colorBtn.style.border = "0";
            colorBtn.style.padding = "0";
            colorBtn.style.margin = "0 8px 0 0";
            colorBtn.style.color = "#9fd3ff";
            colorBtn.style.cursor = "pointer";
            colorBtn.style.fontSize = "12px";
            colorBtn.style.textDecoration = "underline";

            colorBtn.addEventListener("click", function() {
                showAnchorColor = !showAnchorColor;
                colorBtn.textContent = showAnchorColor ? "plain" : "color";
                redrawMap();
            });

            const toggleLabelsBtn = document.createElement("button");
            toggleLabelsBtn.type = "button";
            toggleLabelsBtn.textContent = showAnchorLabels ? "hide labels" : "show labels";
            toggleLabelsBtn.style.background = "none";
            toggleLabelsBtn.style.border = "0";
            toggleLabelsBtn.style.padding = "0";
            toggleLabelsBtn.style.margin = "0";
            toggleLabelsBtn.style.color = "#9fd3ff";
            toggleLabelsBtn.style.cursor = "pointer";
            toggleLabelsBtn.style.fontSize = "12px";
            toggleLabelsBtn.style.textDecoration = "underline";

            toggleLabelsBtn.addEventListener("click", function() {
                showAnchorLabels = !showAnchorLabels;
                toggleLabelsBtn.textContent = showAnchorLabels ? "hide labels" : "show labels";
                redrawMap();
            });
            const selectLabelActions = document.createElement("div");
            selectLabelActions.style.display = "flex";
            selectLabelActions.style.alignItems = "center";
            selectLabelActions.style.gap = "8px";

            selectLabelActions.appendChild(colorBtn);
            selectLabelActions.appendChild(toggleLabelsBtn);

            selectLabelRow.appendChild(selectLabel);
            selectLabelRow.appendChild(selectLabelActions);
            sidePanel.appendChild(selectLabelRow);

            uiSelect = document.createElement("select");
            uiSelect.style.width = "100%";
            uiSelect.style.marginBottom = "10px";
            uiSelect.style.padding = "8px";
            uiSelect.style.background = "#0f0f0f";
            uiSelect.style.color = "#eee";
            uiSelect.style.border = "1px solid #444";
            uiSelect.style.borderRadius = "6px";

            rebuildLandmarkSelectOptions();

            uiSelect.addEventListener("change", function() {
                selectedLandmarkId = uiSelect.value;
                refreshAssignedList();
                refreshStatusDisplay();
                redrawMap();
            });

            sidePanel.appendChild(uiSelect);

            const instructions = document.createElement("div");
            instructions.textContent = "Choose a landmark, then click the map where that landmark truly belongs.";
            instructions.style.color = "#cfcfcf";
            instructions.style.marginBottom = "10px";
            sidePanel.appendChild(instructions);

            const buttonRow = document.createElement("div");
            buttonRow.style.display = "flex";
            buttonRow.style.gap = "8px";
            buttonRow.style.flexWrap = "wrap";
            buttonRow.style.marginBottom = "10px";

            const removeBtn = document.createElement("button");
            removeBtn.type = "button";
            removeBtn.textContent = "Remove Pin";
            removeBtn.style.padding = "8px 10px";
            removeBtn.style.cursor = "pointer";
            removeBtn.addEventListener("click", async function() {
                const lm = getSelectedLandmark();
                if (!lm) return;

                const ok = await removePinFromServer(lm.id);
                if (!ok) return;

                removeAnchorById(lm.id);
                warpModel = buildWarpModel();
                refreshAssignedList();
                redrawMap();
                setStatus(`Removed pin: ${lm.title}`);
            });
            const deleteLandmarkBtn = document.createElement("button");
            deleteLandmarkBtn.type = "button";
            deleteLandmarkBtn.textContent = "Delete Landmark";
            deleteLandmarkBtn.style.padding = "8px 10px";
            deleteLandmarkBtn.style.cursor = "pointer";
            deleteLandmarkBtn.addEventListener("click", async function() {
                const lm = getSelectedLandmark();
                if (!lm) return;

                const confirmed = window.confirm(`Delete landmark "${lm.title}"? This will also remove its pin.`);
                if (!confirmed) return;

                const ok = await deleteLandmarkFromServer(lm.id);
                if (!ok) return;

                removeAnchorById(lm.id);

                const lmIndex = normalizedLandmarks.findIndex(item => item.id === lm.id);
                if (lmIndex >= 0) {
                    normalizedLandmarks.splice(lmIndex, 1);
                }

                selectedLandmarkId = "";
                warpModel = buildWarpModel();
                refreshAssignedList();
                redrawMap();
                setStatus(`Deleted landmark: ${lm.title}`);
            });

            const newLandmarkBtn = document.createElement("button");
            newLandmarkBtn.type = "button";
            newLandmarkBtn.textContent = "New Landmark";
            newLandmarkBtn.style.padding = "8px 10px";
            newLandmarkBtn.style.cursor = "pointer";

            newLandmarkBtn.addEventListener("click", function() {
                openNewLandmarkModal();
            });

            buttonRow.appendChild(removeBtn);
            buttonRow.appendChild(newLandmarkBtn);
            buttonRow.appendChild(deleteLandmarkBtn);

            const placeBtn = document.createElement("button");
            placeBtn.type = "button";
            placeBtn.textContent = "Place";
            placeBtn.style.padding = "8px 10px";
            placeBtn.style.cursor = "pointer";

            placeBtn.addEventListener("click", async function() {
                const lm = getSelectedLandmark();
                if (!lm) {
                    setStatus("No landmark selected.");
                    return;
                }

                if (!vb) {
                    setStatus("Map viewBox not ready yet.");
                    return;
                }

                const predicted = warpLatLngToXY(
                    lm.lat,
                    lm.lng,
                    warpModel,
                    vb
                );

                await assignSelectedLandmarkFromClick(predicted.x, predicted.y);
            });
            buttonRow.appendChild(placeBtn);

            sidePanel.appendChild(buttonRow);

            uiStatus = document.createElement("div");
            uiStatus.style.marginBottom = "10px";
            uiStatus.style.color = "#9fd3ff";
            uiStatus.textContent = "Waiting for map load...";
            sidePanel.appendChild(uiStatus);
            uiEditModal = document.createElement("div");
            uiEditModal.style.position = "fixed";
            uiEditModal.style.inset = "0";
            uiEditModal.style.background = "rgba(0,0,0,0.65)";
            uiEditModal.style.display = "none";
            uiEditModal.style.alignItems = "center";
            uiEditModal.style.justifyContent = "center";
            uiEditModal.style.zIndex = "9999";

            const modalCard = document.createElement("div");
            modalCard.style.width = "100%";
            modalCard.style.maxWidth = "420px";
            modalCard.style.background = "#171717";
            modalCard.style.border = "1px solid #333";
            modalCard.style.borderRadius = "8px";
            modalCard.style.padding = "14px";
            modalCard.style.color = "#eee";

            const modalTitle = document.createElement("div");
            modalTitle.textContent = "Edit Landmark";
            modalTitle.style.fontWeight = "700";
            modalTitle.style.fontSize = "18px";
            modalTitle.style.marginBottom = "12px";
            modalCard.appendChild(modalTitle);

            const titleLabel = document.createElement("div");
            titleLabel.textContent = "Landmark label";
            titleLabel.style.marginBottom = "6px";
            modalCard.appendChild(titleLabel);

            uiEditTitleInput = document.createElement("input");
            uiEditTitleInput.type = "text";
            uiEditTitleInput.style.width = "100%";
            uiEditTitleInput.style.marginBottom = "10px";
            uiEditTitleInput.style.padding = "8px";
            uiEditTitleInput.style.boxSizing = "border-box";
            modalCard.appendChild(uiEditTitleInput);

            const latLabel = document.createElement("div");
            latLabel.textContent = "Latitude";
            latLabel.style.marginBottom = "6px";
            modalCard.appendChild(latLabel);

            uiEditLatInput = document.createElement("input");
            uiEditLatInput.type = "number";
            uiEditLatInput.step = "any";
            uiEditLatInput.style.width = "100%";
            uiEditLatInput.style.marginBottom = "10px";
            uiEditLatInput.style.padding = "8px";
            uiEditLatInput.style.boxSizing = "border-box";
            modalCard.appendChild(uiEditLatInput);

            const lngLabel = document.createElement("div");
            lngLabel.textContent = "Longitude";
            lngLabel.style.marginBottom = "6px";
            modalCard.appendChild(lngLabel);

            uiEditLngInput = document.createElement("input");
            uiEditLngInput.type = "number";
            uiEditLngInput.step = "any";
            uiEditLngInput.style.width = "100%";
            uiEditLngInput.style.marginBottom = "12px";
            uiEditLngInput.style.padding = "8px";
            uiEditLngInput.style.boxSizing = "border-box";
            modalCard.appendChild(uiEditLngInput);

            const modalBtnRow = document.createElement("div");
            modalBtnRow.style.display = "flex";
            modalBtnRow.style.gap = "8px";
            modalBtnRow.style.justifyContent = "flex-end";

            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.textContent = "Cancel";
            cancelBtn.style.padding = "8px 10px";
            cancelBtn.addEventListener("click", closeEditLandmarkModal);

            const saveBtn = document.createElement("button");
            saveBtn.type = "button";
            saveBtn.textContent = "Save";
            saveBtn.style.padding = "8px 10px";
            saveBtn.addEventListener("click", function() {
                void saveEditedLandmark();
            });

            modalBtnRow.appendChild(cancelBtn);
            modalBtnRow.appendChild(saveBtn);
            modalCard.appendChild(modalBtnRow);
            uiEditModal.appendChild(modalCard);
            document.body.appendChild(uiEditModal);
            uiNewLandmarkModal = document.createElement("div");
            uiNewLandmarkModal.style.position = "fixed";
            uiNewLandmarkModal.style.inset = "0";
            uiNewLandmarkModal.style.background = "rgba(0,0,0,0.65)";
            uiNewLandmarkModal.style.display = "none";
            uiNewLandmarkModal.style.alignItems = "center";
            uiNewLandmarkModal.style.justifyContent = "center";
            uiNewLandmarkModal.style.zIndex = "9999";

            const newModalCard = document.createElement("div");
            newModalCard.style.width = "100%";
            newModalCard.style.maxWidth = "460px";
            newModalCard.style.background = "#171717";
            newModalCard.style.border = "1px solid #333";
            newModalCard.style.borderRadius = "8px";
            newModalCard.style.padding = "14px";
            newModalCard.style.color = "#eee";

            const newModalTitle = document.createElement("div");
            newModalTitle.textContent = "New Landmark";
            newModalTitle.style.fontWeight = "700";
            newModalTitle.style.fontSize = "18px";
            newModalTitle.style.marginBottom = "12px";
            newModalCard.appendChild(newModalTitle);

            const newIdLabel = document.createElement("div");
            newIdLabel.textContent = "Landmark id";
            newIdLabel.style.marginBottom = "6px";
            newModalCard.appendChild(newIdLabel);

            const newIdHelp = document.createElement("div");
            newIdHelp.textContent = 'Example: __my_landmark_example__';
            newIdHelp.style.marginBottom = "6px";
            newIdHelp.style.color = "#aaa";
            newIdHelp.style.fontSize = "12px";
            newModalCard.appendChild(newIdHelp);

            uiNewIdInput = document.createElement("input");
            uiNewIdInput.type = "text";
            uiNewIdInput.style.width = "100%";
            uiNewIdInput.style.marginBottom = "10px";
            uiNewIdInput.style.padding = "8px";
            uiNewIdInput.style.boxSizing = "border-box";
            newModalCard.appendChild(uiNewIdInput);

            const newTitleLabel = document.createElement("div");
            newTitleLabel.textContent = "Landmark label";
            newTitleLabel.style.marginBottom = "6px";
            newModalCard.appendChild(newTitleLabel);

            uiNewTitleInput = document.createElement("input");
            uiNewTitleInput.type = "text";
            uiNewTitleInput.style.width = "100%";
            uiNewTitleInput.style.marginBottom = "10px";
            uiNewTitleInput.style.padding = "8px";
            uiNewTitleInput.style.boxSizing = "border-box";
            newModalCard.appendChild(uiNewTitleInput);

            const newLatLabel = document.createElement("div");
            newLatLabel.textContent = "Latitude";
            newLatLabel.style.marginBottom = "6px";
            newModalCard.appendChild(newLatLabel);

            uiNewLatInput = document.createElement("input");
            uiNewLatInput.type = "text";
            uiNewLatInput.style.width = "100%";
            uiNewLatInput.style.marginBottom = "10px";
            uiNewLatInput.style.padding = "8px";
            uiNewLatInput.style.boxSizing = "border-box";
            newModalCard.appendChild(uiNewLatInput);

            const newLngLabel = document.createElement("div");
            newLngLabel.textContent = "Longitude";
            newLngLabel.style.marginBottom = "6px";
            newModalCard.appendChild(newLngLabel);

            uiNewLngInput = document.createElement("input");
            uiNewLngInput.type = "text";
            uiNewLngInput.style.width = "100%";
            uiNewLngInput.style.marginBottom = "12px";
            uiNewLngInput.style.padding = "8px";
            uiNewLngInput.style.boxSizing = "border-box";
            newModalCard.appendChild(uiNewLngInput);

            const newModalBtnRow = document.createElement("div");
            newModalBtnRow.style.display = "flex";
            newModalBtnRow.style.gap = "8px";
            newModalBtnRow.style.justifyContent = "flex-end";

            const newCancelBtn = document.createElement("button");
            newCancelBtn.type = "button";
            newCancelBtn.textContent = "Cancel";
            newCancelBtn.style.padding = "8px 10px";
            newCancelBtn.addEventListener("click", closeNewLandmarkModal);

            const newSaveBtn = document.createElement("button");
            newSaveBtn.type = "button";
            newSaveBtn.textContent = "Save";
            newSaveBtn.style.padding = "8px 10px";
            newSaveBtn.addEventListener("click", function() {
                void saveNewLandmarkFromModal();
            });

            newModalBtnRow.appendChild(newCancelBtn);
            newModalBtnRow.appendChild(newSaveBtn);
            newModalCard.appendChild(newModalBtnRow);
            uiNewLandmarkModal.appendChild(newModalCard);
            document.body.appendChild(uiNewLandmarkModal);

            uiNewLandmarkModal.addEventListener("click", function(e) {
                if (e.target === uiNewLandmarkModal) {
                    closeNewLandmarkModal();
                }
            });
            uiEditModal.addEventListener("click", function(e) {
                if (e.target === uiEditModal) {
                    closeEditLandmarkModal();
                }
            });
            uiHover = document.createElement("div");
            uiHover.style.marginBottom = "10px";
            uiHover.style.color = "#d8d8d8";
            uiHover.textContent = "Hover: --";
            sidePanel.appendChild(uiHover);

            const assignedHeading = document.createElement("div");
            assignedHeading.textContent = "Assigned Anchors";
            assignedHeading.style.fontWeight = "700";
            assignedHeading.style.marginBottom = "6px";
            sidePanel.appendChild(assignedHeading);

            uiAssignedList = document.createElement("div");
            uiAssignedList.style.maxHeight = "280px";
            uiAssignedList.style.overflowY = "auto";
            uiAssignedList.style.border = "1px solid #333";
            uiAssignedList.style.borderRadius = "6px";
            uiAssignedList.style.padding = "8px";
            uiAssignedList.style.background = "#101010";
            sidePanel.appendChild(uiAssignedList);

            refreshAssignedList();
            refreshStatusDisplay();
        }

        function refreshAssignedList() {
            if (!uiAssignedList) return;

            uiAssignedList.innerHTML = "";

            if (!assignedAnchors.length) {
                const empty = document.createElement("div");
                empty.textContent = "No anchors assigned yet.";
                empty.style.color = "#a9a9a9";
                uiAssignedList.appendChild(empty);
                return;
            }

            assignedAnchors
                .slice()
                .sort((a, b) => a.title.localeCompare(b.title))
                .forEach(anchor => {
                    const row = document.createElement("div");
                    row.style.padding = "6px 0";
                    row.style.borderBottom = "1px solid #222";
                    row.style.color = anchor.id === selectedLandmarkId ? "#ffd400" : "#eee";

                    row.textContent =
                        `${anchor.title} — x:${anchor.x.toFixed(1)} y:${anchor.y.toFixed(1)}`;

                    uiAssignedList.appendChild(row);
                });
        }

        async function addLandmarkToServer(landmark) {
            try {
                const response = await fetch("api/addLandmark.php", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    cache: "no-store",
                    body: JSON.stringify({
                        mapKey: mapKey,
                        id: landmark.id,
                        title: landmark.title,
                        lat: landmark.lat,
                        lng: landmark.lng
                    })
                });

                const result = await response.json();

                if (response.ok && result && result.status === "success") {
                    return true;
                }

                setStatus(
                    (result && result.message) ? result.message : "Failed to add landmark."
                );
                return false;
            } catch (error) {
                console.log("[addLandmarkToServer] error:", error);
                setStatus("Failed to add landmark.");
                return false;
            }
        }

        async function updateLandmarkOnServer(landmark) {
            try {
                const response = await fetch("api/updateLandmark.php", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    cache: "no-store",
                    body: JSON.stringify({
                        mapKey: mapKey,
                        id: landmark.id,
                        title: landmark.title,
                        lat: landmark.lat,
                        lng: landmark.lng
                    })
                });

                const result = await response.json();

                if (response.ok && result && result.status === "success") {
                    return true;
                }

                setStatus(
                    (result && result.message) ? result.message : "Failed to update landmark."
                );
                return false;
            } catch (error) {
                console.log("[updateLandmarkOnServer] error:", error);
                setStatus("Failed to update landmark.");
                return false;
            }
        }

        function refreshStatusDisplay() {
            if (!uiStatus) return;

            const lm = getSelectedLandmark();
            if (!lm) {
                uiStatus.textContent = `Map ready. Anchors: ${assignedAnchors.length}`;
                return;
            }

            uiStatus.innerHTML = "";
            uiStatus.style.color = "#9fd3ff";

            const labelSpan = document.createElement("span");
            labelSpan.textContent =
                `Selected: ${lm.title} | Expected lat/lng: ${lm.lat.toFixed(6)}, ${lm.lng.toFixed(6)} `;

            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.textContent = "edit";
            editBtn.style.marginLeft = "6px";
            editBtn.style.padding = "2px 6px";
            editBtn.style.fontSize = "12px";
            editBtn.style.cursor = "pointer";

            editBtn.addEventListener("click", function() {
                openEditLandmarkModal();
            });

            uiStatus.appendChild(labelSpan);
            uiStatus.appendChild(editBtn);
        }

        function openEditLandmarkModal() {
            const lm = getSelectedLandmark();
            if (!lm || !uiEditModal) return;

            uiEditTitleInput.value = lm.title;
            uiEditLatInput.value = String(lm.lat);
            uiEditLngInput.value = String(lm.lng);
            uiEditModal.style.display = "flex";
        }

        function closeEditLandmarkModal() {
            if (!uiEditModal) return;
            uiEditModal.style.display = "none";
        }

        function openNewLandmarkModal() {
            if (!uiNewLandmarkModal) return;

            uiNewIdInput.value = "";
            uiNewTitleInput.value = "";
            uiNewLatInput.value = "";
            uiNewLngInput.value = "";
            uiNewLandmarkModal.style.display = "flex";
        }

        function closeNewLandmarkModal() {
            if (!uiNewLandmarkModal) return;
            uiNewLandmarkModal.style.display = "none";
        }

        async function saveNewLandmarkFromModal() {
            const cleanId = String(uiNewIdInput.value || "").trim();
            const cleanTitle = String(uiNewTitleInput.value || "").trim();
            const lat = Number(String(uiNewLatInput.value || "").trim());
            const lng = Number(String(uiNewLngInput.value || "").trim());

            if (!cleanId) {
                setStatus("Landmark id is required.");
                return;
            }

            if (!cleanTitle) {
                setStatus("Landmark title is required.");
                return;
            }

            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                setStatus("Invalid latitude or longitude.");
                return;
            }

            const existing = normalizedLandmarks.find(item => item.id === cleanId);
            if (existing) {
                setStatus(`Landmark id already exists: ${cleanId}`);
                return;
            }

            const ok = await addLandmarkToServer({
                id: cleanId,
                title: cleanTitle,
                lat: lat,
                lng: lng
            });

            if (!ok) return;

            normalizedLandmarks.push({
                id: cleanId,
                title: cleanTitle,
                lat: lat,
                lng: lng
            });

            rebuildLandmarkSelectOptions();
            uiSelect.value = cleanId;
            selectedLandmarkId = cleanId;
            redrawMap();
            refreshStatusDisplay();
            closeNewLandmarkModal();
            setStatus(`Added landmark: ${cleanTitle}`);
        }

        async function saveEditedLandmark() {
            const lm = getSelectedLandmark();
            if (!lm) return;

            const nextTitle = String(uiEditTitleInput.value || "").trim();
            const nextLat = Number(uiEditLatInput.value);
            const nextLng = Number(uiEditLngInput.value);

            if (!nextTitle) {
                setStatus("Landmark title is required.");
                return;
            }

            if (!Number.isFinite(nextLat) || !Number.isFinite(nextLng)) {
                setStatus("Invalid latitude or longitude.");
                return;
            }

            const ok = await updateLandmarkOnServer({
                id: lm.id,
                title: nextTitle,
                lat: nextLat,
                lng: nextLng
            });

            if (!ok) return;

            const lmIndex = normalizedLandmarks.findIndex(item => item.id === lm.id);
            if (lmIndex >= 0) {
                normalizedLandmarks[lmIndex] = {
                    ...normalizedLandmarks[lmIndex],
                    title: nextTitle,
                    lat: nextLat,
                    lng: nextLng
                };
            }

            const anchorIndex = assignedAnchors.findIndex(item => item.id === lm.id);
            if (anchorIndex >= 0) {
                assignedAnchors[anchorIndex] = {
                    ...assignedAnchors[anchorIndex],
                    title: nextTitle,
                    lat: nextLat,
                    lng: nextLng
                };
            }

            warpModel = buildWarpModel();
            rebuildLandmarkSelectOptions();
            refreshAssignedList();
            redrawMap();
            refreshStatusDisplay();
            closeEditLandmarkModal();
        }

        function setStatus(text) {
            if (uiStatus) {
                uiStatus.textContent = text;
            }
        }

        function clearLayer(layer) {
            while (layer && layer.firstChild) {
                layer.removeChild(layer.firstChild);
            }
        }

        function redrawMap() {
            if (!svg || !vb || !markerLayer || !anchorLayer) return;

            clearLayer(markerLayer);
            clearLayer(anchorLayer);

            warpModel = buildWarpModel();

            const anchorsWithError = assignedAnchors.map((anchor) => {
                let errorPx = null;

                if (assignedAnchors.length >= 4) {
                    const otherAnchors = assignedAnchors.filter(item => item.id !== anchor.id);
                    const tempWarpModel = {
                        anchors: otherAnchors.slice(),
                        triangles: buildAllTriangles(otherAnchors)
                    };

                    if (tempWarpModel.anchors.length >= 3 && tempWarpModel.triangles.length) {
                        const predicted = warpLatLngToXY(anchor.lat, anchor.lng, tempWarpModel, vb);
                        const dx = predicted.x - anchor.x;
                        const dy = predicted.y - anchor.y;
                        errorPx = Math.sqrt((dx * dx) + (dy * dy));
                    }
                }

                return {
                    ...anchor,
                    errorPx
                };
            });

            data.forEach((item) => {
                if (typeof item.x === "number" && typeof item.y === "number") {
                    createMarker(markerLayer, item);
                    return;
                }

                if (typeof item.lat === "number" && typeof item.lng === "number") {
                    const warped = warpLatLngToXY(item.lat, item.lng, warpModel, vb);
                    createMarker(markerLayer, {
                        ...item,
                        x: warped.x,
                        y: warped.y
                    });
                }
            });

            if (showCalibrationPoints) {
                anchorsWithError.forEach((anchor) => {
                    createAnchorDot(anchorLayer, anchor, anchor.id === selectedLandmarkId);
                    if (showAnchorLabels) {
                        createAnchorLabel(anchorLayer, anchor);
                    }
                });

                const selectedLandmark = getSelectedLandmark();
                const assignedIds = getAssignedAnchorIds();

                if (
                    selectedLandmark &&
                    !assignedIds.has(selectedLandmark.id)
                ) {
                    const predicted = warpLatLngToXY(
                        selectedLandmark.lat,
                        selectedLandmark.lng,
                        warpModel,
                        vb
                    );

                    createPredictedLandmarkDot(anchorLayer, {
                        ...selectedLandmark,
                        x: predicted.x,
                        y: predicted.y
                    }, true);
                }
            }

            refreshAssignedList();
            rebuildLandmarkSelectOptions();
            refreshStatusDisplay();
        }

        async function assignSelectedLandmarkFromClick(svgX, svgY) {
            const lm = getSelectedLandmark();
            if (!lm) {
                setStatus("No landmark selected.");
                return;
            }

            const anchor = {
                id: lm.id,
                title: lm.title,
                lat: lm.lat,
                lng: lm.lng,
                x: svgX,
                y: svgY
            };

            upsertAnchor(anchor);
            warpModel = buildWarpModel();
            redrawMap();
            setStatus(`Assigned ${lm.title} to x:${svgX.toFixed(1)} y:${svgY.toFixed(1)}`);
            await saveAnchorToServer(anchor);
        }

        buildCalibrationPanel();

        /* ---------- LOAD SVG ---------- */
        fetch(mapSrc)
            .then((r) => r.text())
            .then((svgText) => {
                mapWrap.insertAdjacentHTML("afterbegin", svgText);
                svg = mapWrap.querySelector("svg");
                if (!svg) return;
                svg.querySelectorAll("title").forEach(function(node) {
                    node.remove();
                });
                if (!svg.hasAttribute("viewBox")) {
                    const w = svg.getAttribute("width");
                    const h = svg.getAttribute("height");
                    if (w && h) {
                        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
                    }
                }

                svg.style.display = "block";
                svg.style.width = "100%";
                svg.style.height = "100%";
                svg.style.maxWidth = "none";
                svg.style.maxHeight = "none";
                svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
                Object.assign(svg.style, mapStyles);

                vb = svg.viewBox.baseVal;

                const border = document.createElementNS("http://www.w3.org/2000/svg", "rect");
                border.setAttribute("x", vb.x);
                border.setAttribute("y", vb.y);
                border.setAttribute("width", vb.width);
                border.setAttribute("height", vb.height);
                border.setAttribute("fill", "#ffffff");
                border.setAttribute("stroke", "grey");
                border.setAttribute("stroke-width", "3");
                border.setAttribute("pointer-events", "none");
                //svg.insertBefore(border, svg.firstChild);

                markerLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
                anchorLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");

                svg.appendChild(markerLayer);
                svg.appendChild(anchorLayer);

                applyViewTransform();

                mapWrap.addEventListener("wheel", function(e) {
                    e.preventDefault();
                    if (e.deltaY < 0) {
                        zoomIn();
                    } else {
                        zoomOut();
                    }
                }, {
                    passive: false
                });

                mapWrap.addEventListener("mousedown", function(e) {
                    if (e.button !== 0) return;
                    beginMapDrag(e.clientX, e.clientY);
                });

                window.addEventListener("mousemove", function(e) {
                    continueMapDrag(e.clientX, e.clientY);
                });

                window.addEventListener("mouseup", function() {
                    endMapDrag();
                });

                mapWrap.addEventListener("mouseleave", function() {
                    endMapDrag();
                });

                const setupPromise = skipRemoteSetup
    ? Promise.resolve()
    : Promise.all([
        loadLandmarksFromServer(),
        loadAnchorsFromServer()
    ]);

setupPromise.finally(function () {
    redrawMap();
    setStatus(`Map loaded. Anchors: ${assignedAnchors.length}`);

    requestAnimationFrame(function () {
        if (typeof onRenderComplete === "function") {
            onRenderComplete({
                markerCount: Array.isArray(data) ? data.length : 0
            });
        }
    });
});

                svg.addEventListener("click", function(e) {
                    const pt = svg.createSVGPoint();
                    pt.x = e.clientX;
                    pt.y = e.clientY;

                    const svgPoint = pt.matrixTransform(svg.getScreenCTM().inverse());
                    const geo = inverseWarpXYToLatLng(svgPoint.x, svgPoint.y, warpModel, vb);

                    window.dispatchEvent(new CustomEvent("bwMapClickReadout", {
                        detail: {
                            x: svgPoint.x.toFixed(1),
                            y: svgPoint.y.toFixed(1),
                            lat: geo.lat.toFixed(6),
                            lng: geo.lng.toFixed(6)
                        }
                    }));
                });
                if (enableCalibration) {
                    svg.style.cursor = "crosshair";

                    svg.addEventListener("click", function(e) {
                        const pt = svg.createSVGPoint();
                        pt.x = e.clientX;
                        pt.y = e.clientY;

                        const svgPoint = pt.matrixTransform(svg.getScreenCTM().inverse());
                        void assignSelectedLandmarkFromClick(svgPoint.x, svgPoint.y);
                    });
                }

                svg.addEventListener("mousemove", function(e) {
                    const pt = svg.createSVGPoint();
                    pt.x = e.clientX;
                    pt.y = e.clientY;

                    const svgPoint = pt.matrixTransform(svg.getScreenCTM().inverse());
                    const geo = inverseWarpXYToLatLng(svgPoint.x, svgPoint.y, warpModel, vb);

                    svg.dataset.hoverLat = String(geo.lat);
                    svg.dataset.hoverLng = String(geo.lng);

                    if (uiHover) {
                        uiHover.textContent =
                            `Hover: lat ${geo.lat.toFixed(4)}, lng ${geo.lng.toFixed(4)} | x ${svgPoint.x.toFixed(1)}, y ${svgPoint.y.toFixed(1)}`;
                    }
                });

                //setStatus(`Map loaded. Anchors: ${assignedAnchors.length}`);
            });

        mapWrap.appendChild(overlay);
        container.appendChild(mapWrap);

        if (showCalibrationPanel) {
            container.appendChild(sidePanel);
        }
        container.updateData = function (nextData = [], renderDone = null) {
        data.length = 0;
        nextData.forEach(function (item) {
        data.push(item);
        });
        redrawMap();
        requestAnimationFrame(function () {
        if (typeof renderDone === "function") {
            renderDone({
                markerCount: data.length
            });
        }
        if (typeof onRenderComplete === "function") {
            onRenderComplete({
                markerCount: data.length
            });
        }
        });
        };
        container.zoomIn = zoomIn;
        container.zoomOut = zoomOut;
        container.resetView = resetView;
        return container;
    }

    global.contentMapView = contentMapView;
})(window);