
import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
    const host = request.headers.get("host")?.split(":")[0].toLowerCase();
    if (host === "app.goclegal.com" && request.nextUrl.pathname === "/") {
        return NextResponse.rewrite(new URL("/platform", request.url));
    }
    return NextResponse.next();
}

export const config = { matcher: ["/"] };
