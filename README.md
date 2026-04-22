Portable Visitor Logging Package

This package logs page visits and provides a viewer page for reviewing traffic, unique visitors, and IP location lookups.

It is designed to be portable across domains and across install directories. The package does not require the install folder to be named any specific thing.

What it does
Logs page visits
Stores raw visit history
Stores a rolling unique-visitor summary
Provides a browser-based viewer page
Provides server-side IP lookup for the viewer
Folder name

You can name the package directory whatever you want.

Examples:

/analytics/
/visitorlogs/
/stats/
/tracking/

Wherever this README says your-package-folder, replace it with your actual folder name.

Main files
your-package-folder/index.php — viewer page
your-package-folder/loader.php — simple include file for page tracking
your-package-folder/js/visitorLogger.js — browser logger
your-package-folder/inc/visitorLogger.php — server-side visit logger
your-package-folder/inc/ipLookup.php — server-side IP lookup endpoint
Data files
your-package-folder/logs/visits.log
your-package-folder/logs/unique_visitors.json
Install
Copy the package folder into your site root.
Name the folder whatever you want.
Make sure logs/ is writable by PHP.
Include loader.php on pages you want tracked.
Open index.php inside that same folder to view the logs.
Example install paths

If your folder is named analytics:

viewer: /analytics/index.php
loader include: /analytics/loader.php

If your folder is named visitorlogs:

viewer: /visitorlogs/index.php
loader include: /visitorlogs/loader.php
PHP include example

head.php

<?php require $_SERVER['DOCUMENT_ROOT'] . '/your-package-folder/loader.php'; ?>

Example with a real folder name:

head.php

<?php require $_SERVER['DOCUMENT_ROOT'] . '/analytics/loader.php'; ?>

Yes. If you rename the folder, that include path must use the new folder name.

HTML example

page.html

<script src="/your-package-folder/js/visitorLogger.js"></script>
JavaScript example

app.js

fetch("/your-package-folder/inc/ipLookup.php?ip=8.8.8.8")
  .then(r => r.json())
  .then(data => console.log(data));

Use the server-side lookup endpoint from your own site. Do not call third-party IP providers directly from browser code.

Python example

example.py

import requests

url = "https://example.com/your-package-folder/inc/ipLookup.php"
response = requests.post(url, json={"ips": ["8.8.8.8", "1.1.1.1"]}, timeout=15)
print(response.json())
Viewer

Open:

/your-package-folder/index.php

That page reads the log files and shows the visitor data.

Logging behavior

The browser logger sends visit data to:

/your-package-folder/inc/visitorLogger.php

The logger writes to:

your-package-folder/logs/visits.log
your-package-folder/logs/unique_visitors.json
Locking

If this file exists:

your-package-folder/.logs-locked

then log-loading behavior can be treated as locked until that file is removed.

Notes
Keep logs/ non-browsable
Make sure logs/ is writable by PHP
Use the same folder name consistently in include paths
The package is portable across domains and folder names
Quick reminder

If you rename the folder, update any hardcoded include or script path that points to it. The package code itself should stay portable as long as those entry-point references match the actual folder name.