/* File: ../js/visitorLogger.js
   Client-side visitor logger with debug mode
*/

(function () {

    // ===== CONFIG =====
    const endpoint = (document.currentScript?.dataset?.analyticsBase || "/analytics") + "/inc/visitorLogger.php";    const DEBUG = false;
    // ==================

    function dlog(...args) {
        if (DEBUG) console.log("[visitorLogger]", ...args);
    }

    try {
        dlog("Logger booting");

        function getUTM() {
            const params = new URLSearchParams(window.location.search);
            return {
                utm_source: params.get("utm_source") || "",
                utm_medium: params.get("utm_medium") || "",
                utm_campaign: params.get("utm_campaign") || ""
            };
        }

        function getSourceName(ref) {
            if (!ref) return "Direct";

            try {
                const host = new URL(ref).hostname.toLowerCase();

                if (host.includes("google")) return "Google";
                if (host.includes("t.co") || host.includes("twitter") || host.includes("x.com")) return "Twitter";
                if (host.includes("instagram")) return "Instagram";
                if (host.includes("facebook") || host.includes("fb.")) return "Facebook";
                if (host.includes("reddit")) return "Reddit";
                if (host.includes("bing")) return "Bing";
                if (host.includes("duckduckgo")) return "DuckDuckGo";

                return host;
            } catch {
                return "Unknown";
            }
        }

        const referrer = document.referrer || "";
        const utm = getUTM();

        dlog("Referrer:", referrer);
        dlog("UTM:", utm);

        const payload = {
            ts: new Date().toISOString(),
            url: window.location.href,
            path: window.location.pathname,
            referrer: referrer,
            sourceName: utm.utm_source || getSourceName(referrer),
            utm_source: utm.utm_source,
            utm_medium: utm.utm_medium,
            utm_campaign: utm.utm_campaign,
            userAgent: navigator.userAgent || "",
            screen: {
                w: window.screen.width,
                h: window.screen.height
            },
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
            rand: Math.random().toString(36).slice(2)
        };

        dlog("Payload prepared:", payload);
        dlog("Sending to:", endpoint);

        fetch(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload),
            keepalive: true
        })
            .then(r => {
                dlog("HTTP status:", r.status);
                return r.text();
            })
            .then(t => {
                dlog("Server response:", t);
                if (t && t !== "OK") {
                    console.error("visitorLogger server error:", t);
                }
            })
            .catch(err => {
                console.error("visitorLogger fetch failed:", err);
                console.error("Payload was:", payload);
            });

        dlog("Fetch dispatched (async)");

    } catch (e) {
        console.error("visitorLogger fatal error:", e);
    }

})();
