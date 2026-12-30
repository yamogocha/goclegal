
"use client";

import posthog from "posthog-js";

type ErrorContext = {
    area?: string;
    action?: string;
};

let lastReport = "";
let lastReportAt = 0;

export async function reportClientError(error: unknown, context: ErrorContext = {}) {
    const err = error instanceof Error ? error : new Error(String(error));
    if (shouldIgnoreError(err)) return;

    const signature = `${err.name}:${err.message}:${context.area}:${context.action}`;
    if (signature === lastReport && Date.now() - lastReportAt < 5000) return;
    lastReport = signature;
    lastReportAt = Date.now();

    try {
        if (posthog.__loaded) posthog.captureException(err, context);

        const replayUrl = posthog.__loaded
            ? posthog.get_session_replay_url({ withTimestamp: true, timestampLookBack: 30 })
            : "";

        await fetch("/api/errors", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            keepalive: true,
            body: JSON.stringify({
                name: err.name,
                message: err.message,
                ...context,
                page: window.location.pathname.replace(/\/[^/]+(?=\/|$)/g, "/[id]"),
                browser: navigator.userAgent,
                sessionId: posthog.__loaded ? posthog.get_session_id() : "",
                replayUrl
            })
        });
    } catch (reportError) {
        console.error("[CLIENT ERROR REPORTING FAILED]", reportError);
    }
}

function shouldIgnoreError(error: Error) {
    return error.name === "ResizeObserverError" ||
        /ResizeObserver loop/i.test(error.message);
}
