import { NextRequest, NextResponse } from "next/server";
import { serverClient } from "@/sanity/serverClient";

export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
    try {
        const { code } = await params;
        const type = req.nextUrl.searchParams.get("type") || "intake";
        if (!/^[A-Za-z0-9_-]{8}$/.test(code) || !["intake", "interrogatories"].includes(type))
            return new NextResponse("Invalid link", { status: 404 });

        const record = await serverClient.fetch(
            `*[_type == "clientType" && portalShortCode == $code][0]{_id,clientAccessToken}`,
            { code }
        );
        if (!record?._id || !record?.clientAccessToken)
            return new NextResponse("Link not found or expired", { status: 404 });

        const path = type === "intake" ? "signUp" : "interrogatories";
        const target = new URL(`/portal/${encodeURIComponent(record._id)}/${path}`, req.url);
        target.searchParams.set("token", record.clientAccessToken);
        return NextResponse.redirect(target, 302);
    } catch (error) {
        console.error("SHORT LINK REDIRECT ERROR", error);
        return new NextResponse("Unable to open link", { status: 500 });
    }
}