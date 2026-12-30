async function notifySlackAlerts(message: string) {
    if (!process.env.SLACK_ALERTS_URL) return;

    await fetch(process.env.SLACK_ALERTS_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            text: message,
        }),
    });
}

async function notifySlackReports(message: string) {
    if (!process.env.SLACK_REPORTS_URL) return;

    await fetch(process.env.SLACK_REPORTS_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            text: message,
        }),
    });
}

export function getErrorMessage(err: unknown): string {
    if (err instanceof Error) {
        return err.stack || err.message;
    }

    if (typeof err === "string") {
        return err;
    }

    try {
        return JSON.stringify(err, null, 2);
    } catch {
        return String(err);
    }
}

export async function notifySlackError(
    title: string,
    err: unknown,
    extra?: Record<string, unknown>
) {
    const payload = {
        title,
        error: getErrorMessage(err),
        timestamp: new Date().toISOString(),
        ...extra,
    };

    console.error(`[${title}]`, payload);

    try {
        await notifySlackAlerts(
            `❌ ${title}\n\n${JSON.stringify(payload, null, 2)}`
        );
    } catch (slackErr) {
        console.error(
            "[SLACK ALERTS NOTIFICATION ERROR]",
            getErrorMessage(slackErr)
        );
    }
}

export async function notifySlackResult(
    title: string,
    result: unknown,
    extra?: Record<string, unknown>
) {
    const payload = {
        title,
        result,
        timestamp: new Date().toISOString(),
        ...extra,
    };

    console.error(`[${title}]`, payload);

    try {
        await notifySlackReports(
            `✅ ${title}\n\n${JSON.stringify(payload, null, 2)}`
        );
    } catch (slackErr) {
        console.error(
            "[SLACK REPORTSNOTIFICATION ERROR]",
            getErrorMessage(slackErr)
        );
    }
}

export async function notifySlackClientError(report: {
    message: string;
    name?: string;
    area?: string;
    action?: string;
    page?: string;
    browser?: string;
    sessionId?: string;
    replayUrl?: string;
}) {
    const clean = (v: unknown, max = 500) =>
        String(v ?? "Unknown").replace(/[\r\n]/g, " ").slice(0, max);
    const replay = (() => {
        try {
            const u = new URL(report.replayUrl || "");
            return ["us.posthog.com", "eu.posthog.com", "app.posthog.com"].includes(u.hostname) &&
                u.protocol === "https:" && u.pathname.includes("/replay/")
                ? `<${u.toString()}|▶ View PostHog Session Recording>`
                : "Unavailable";
        } catch { return "Unavailable"; }
    })();
    const message = [
        "🚨 *GOC LEGAL — CLIENT UI ERROR*",
        `*Error:* ${clean(report.name)} — ${clean(report.message)}`,
        `*Area:* ${clean(report.area)}`,
        `*Action:* ${clean(report.action)}`,
        `*Page:* ${clean(report.page)}`,
        `*Browser:* ${clean(report.browser)}`,
        `*Session ID:* ${clean(report.sessionId, 100)}`,
        `*Recording:* ${replay}`,
        `*Time:* ${new Date().toISOString()}`
    ].join("\n");
    console.error("[CLIENT UI ERROR]", { ...report, replayUrl: undefined });
    try {
        await notifySlackAlerts(message);
    } catch (error) {
        console.error("[SLACK CLIENT ERROR]", getErrorMessage(error));
    }
}

