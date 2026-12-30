
import posthog from "posthog-js";
import { reportClientError } from "@/lib/clientError";

const key = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;

const safeUrl = (url: string) =>
    url.split(/[?#]/, 1)[0].replace(/(\/api)?\/portal\/[^/]+/g, "$1/portal/[redacted]");

if (process.env.NODE_ENV === "production" && key && host) {
    posthog.init(key, {
        api_host: host,
        defaults: "2026-08-30",
        autocapture: true,
        capture_exceptions: true,
        session_recording: {
            maskAllInputs: true,
            maskTextSelector: "*",
            recordHeaders: false,
            recordBody: false,
            maskCapturedNetworkRequestFn: (request) => {
                request.name = safeUrl(request.name);
                request.requestBody = undefined;
                request.responseBody = undefined;
                return request;
            },
        },
        before_send: (event) => {
            if (event.properties) {
                for (const field of ["$current_url", "$initial_current_url", "$pathname", "$referrer"]) {
                    const value = event.properties[field];
                    if (typeof value === "string") event.properties[field] = safeUrl(value);
                }
            }
            return event;
        },
    });
}

if (typeof window !== "undefined") {
    window.addEventListener("error", (event) => {
        void reportClientError(
            event.error || new Error(event.message || "Unknown browser error"),
            { area: "global", action: "window_error" }
        );
    });

    window.addEventListener("unhandledrejection", (event) => {
        void reportClientError(
            event.reason,
            { area: "global", action: "unhandled_promise" }
        );
    });
}
