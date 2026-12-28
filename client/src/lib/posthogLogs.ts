import { SeverityNumber } from "@opentelemetry/api-logs"
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http"
import { resourceFromAttributes } from "@opentelemetry/resources"
import { BatchLogRecordProcessor, LoggerProvider } from "@opentelemetry/sdk-logs"

// Server-only. Dedicated PostHog logs exporter: only lines emitted through logInfo / logError
// below are exported. The app's existing console output and loggers are not routed here.
// To export those too, call these helpers from them (or wrap console) -- nothing is attached globally.

type Attributes = Record<string, string | number | boolean>

function createProvider(): LoggerProvider | null {
    const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim()
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim()
    const missing = !token ? "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN" : !host ? "NEXT_PUBLIC_POSTHOG_HOST" : null
    if (missing || !token || !host) {
        if (process.env.NODE_ENV !== "production") {
            console.warn(`${missing} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missing} is configured`)
        }
        return null
    }
    return new LoggerProvider({
        resource: resourceFromAttributes({ "service.name": "goclegal-web" }),
        processors: [
            new BatchLogRecordProcessor({
                exporter: new OTLPLogExporter({
                    url: `${host.replace(/\/+$/, "")}/i/v1/logs`,
                    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                    timeoutMillis: 2000,
                }),
            }),
        ],
    })
}

let provider: LoggerProvider | null | undefined

function getProvider() {
    if (provider === undefined) {
        try {
            provider = createProvider()
        } catch {
            provider = null
        }
    }
    return provider
}

function emit(severityNumber: SeverityNumber, severityText: string, body: string, attributes?: Attributes) {
    try {
        // Logger comes from the provider we built, not the global logs API.
        getProvider()?.getLogger("goclegal-posthog-logs").emit({ body, severityNumber, severityText, attributes })
    } catch {
        // Logging must never break the app's own work
    }
}

export const logInfo = (body: string, attributes?: Attributes) => emit(SeverityNumber.INFO, "INFO", body, attributes)
export const logError = (body: string, attributes?: Attributes) => emit(SeverityNumber.ERROR, "ERROR", body, attributes)

// Bounded, never-throwing flush for short-lived handlers (cron routes). Not awaited at boot.
export async function flushPostHogLogs() {
    const p = provider
    if (!p) return
    try {
        await Promise.race([p.forceFlush(), new Promise((resolve) => setTimeout(resolve, 2000))])
    } catch {
        // ignore
    }
}
