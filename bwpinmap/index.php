<?php
// File: /bwpinmap/index.php
define('BW_VERSION', '1.0.037');
?>
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>BW Pin Map</title>

    <script src="js/contentMapView.js?v=<?php echo BW_VERSION; ?>"></script>
    <link rel="stylesheet" href="../css/navbar.css?v=<?php echo BW_VERSION; ?>">
    <link rel="icon" href="../favicon.ico">
    <?php $defaultMapKey = 'continentalUSPlusT'; ?>

    <style>
        body {
            margin: 0;
            background: #111;
            color: #eee;
            font-family: Arial, sans-serif;
        }

        .pageWrap {
            max-width: 1400px;
            margin: 0 auto;
            padding: 16px;
        }

        .title {
            font-size: 28px;
            font-weight: bold;
            margin: 12px 0 8px;
        }

        .subtitle {
            color: #bbb;
            margin-bottom: 14px;
        }

        .mapSection {
            display: flex;
            gap: 16px;
            align-items: flex-start;
            flex-wrap: wrap;
        }

        #mapColumn {
            flex: 1 1 780px;
            min-width: 320px;
        }

        #mapMount {
            width: 100%;
            background: #fff;
            border: 1px solid #444;
            border-radius: 8px;
            overflow: hidden;
        }

        .sidePanel {
            flex: 0 0 320px;
            background: #1a1a1a;
            border: 1px solid #333;
            border-radius: 8px;
            padding: 14px;
        }

        .panelTitle {
            font-size: 20px;
            font-weight: bold;
            margin-bottom: 10px;
        }

        .panelText {
            color: #ccc;
            line-height: 1.4;
            margin-bottom: 12px;
        }

        .panelBlock {
            margin-bottom: 14px;
        }

        .panelLabel {
            font-weight: bold;
            margin-bottom: 6px;
        }

        .pageHeaderRow {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 16px;
            flex-wrap: wrap;
        }

        .mapChooserBar {
            display: flex;
            gap: 8px;
            align-items: center;
            margin-top: 12px;
        }

        .mapChooserBar select,
        .mapChooserBar button {
            padding: 8px 10px;
            border-radius: 6px;
            border: 1px solid #444;
            background: #1a1a1a;
            color: #eee;
        }

        @media (max-width: 900px) {
            .mapSection {
                flex-direction: column;
            }

            .sidePanel {
                flex: 1 1 auto;
                width: 100%;
            }

            .pageHeaderRow {
                flex-direction: column;
                align-items: stretch;
            }

            .mapChooserBar {
                width: 100%;
            }
        }
    </style>
</head>

<body>
    <div class="pageWrap">

        <?php require __DIR__ . '/../ui/siteHeader.php'; ?>
        <?php require __DIR__ . '/../ui/navbar.php'; ?>

        <div class="pageHeaderRow">
            <div>
                <div class="title">BW Pin Map</div>
                <div class="subtitle">Map calibration staging area.</div>
            </div>

            <div class="mapChooserBar">
                <select id="mapSelector">
                    <option value="continentalUSPlusT">Continental US + Territories</option>
                    <option value="texasRoads">Texas Roads</option>
                </select>

                <button type="button" id="addMapBtn">Add Map</button>
            </div>
        </div>

        <div class="mapSection">
            <div id="mapColumn">
                <div id="mapMount"></div>
            </div>

            <div class="sidePanel">
                <div class="panelTitle">Map Tools</div>

                <div class="panelBlock">
                    <div class="panelLabel">Current goal</div>
                    <div class="panelText">
                        Use this page to test the map widget and later add landmark calibration controls.
                    </div>
                </div>

                <div class="panelBlock">
                    <div class="panelLabel">Map set</div>
                    <div class="panelText" id="mapSetLabel">US Map</div>
                </div>

                <div class="panelBlock">
                    <div class="panelLabel">Status</div>
                    <div class="panelText" id="mapStatus">Map loading...</div>
                </div>
            </div>
        </div>
    </div>

    <?php require __DIR__ . '/../ui/footer.php'; ?>

    <script src="../js/navbar.js?v=<?php echo BW_VERSION; ?>"></script>
    <script>
        (function () {
            const mapMount = document.getElementById("mapMount");
            const mapStatus = document.getElementById("mapStatus");
            const mapSelector = document.getElementById("mapSelector");
            const addMapBtn = document.getElementById("addMapBtn");

            const sampleData = [];
            const defaultMapKey = "<?php echo $defaultMapKey; ?>";

            const mapWidget = contentMapView({
                mode: "us-full",
                mapKey: defaultMapKey,
                mapSrc: `data/maps/${defaultMapKey}/map_${defaultMapKey}.svg`,
                data: sampleData,
                enableCalibration: true,
                showCalibrationPanel: true,
                styles: {
                    width: "100%"
                },
                mapStyles: {
                    background: "#fff"
                },
                markerStyles: {
                    fill: "#d22",
                    stroke: "#111",
                    strokeWidth: "1"
                },
                onMarkerClick: function (item) {
                    mapStatus.textContent = "Clicked: " + (item.title || "Untitled");
                }
            });

            mapMount.appendChild(mapWidget);
            mapStatus.textContent = "Map loaded.";
            mapSelector.addEventListener("change", function () {
                mapStatus.textContent = "Selected map: " + mapSelector.value;
            });

            addMapBtn.addEventListener("click", function () {
                mapStatus.textContent = "Add Map not hooked up yet.";
            });
        })();
    </script>
</body>

</html>