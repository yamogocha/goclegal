
import { NextRequest, NextResponse } from "next/server";
import { notifySlackClientError } from "@/lib/error";

export const runtime = "nodejs";

const clean = (v: unknown, max = 500) =>
    typeof v === "string"
        ? v.replace(/[\r\n]/g, " ").replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, "[email]").slice(0, max)
        : "";

export async function POST(req: NextRequest) {
    try {
        const origin = req.headers.get("origin");
        if (!origin || new URL(origin).origin !== new URL(req.url).origin)
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });

        const length = Number(req.headers.get("content-length") || 0);
        if (length > 8192) return NextResponse.json({ error: "Payload too large" }, { status: 413 });

        const body = await req.json();
        if (!body || typeof body !== "object" || Array.isArray(body))
            return NextResponse.json({ error: "Invalid payload" }, { status: 400 });

        const message = clean(body.message);
        if (!message) return NextResponse.json({ error: "Missing error message" }, { status: 400 });

        await notifySlackClientError({
            message,
            name: clean(body.name, 100),
            area: clean(body.area, 100),
            action: clean(body.action, 100),
            page: clean(body.page, 200),
            browser: clean(body.browser, 200),
            sessionId: clean(body.sessionId, 100),
            replayUrl: clean(body.replayUrl, 1000)
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("[UNIVERSAL ERROR API]", error);
        return NextResponse.json({ error: "Unable to report error" }, { status: 500 });
    }
}
