import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { groq } from "next-sanity";
import { serverClient } from "@/sanity/serverClient";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ clientId: string }> };
const MAX_BATCH_BYTES = 3 * 1024 * 1024;
const SHARE_EXPIRY_DAYS = 7;

async function getClient(clientId: string) {
    return serverClient.fetch(groq`*[_type=="clientType" && (_id==$clientId || clientId==$clientId)][0]{
        _id, clientName,
        "medicalRecordsId": medicalRecords->_id,
        "mriImages": medicalRecords->mriImages[]{...,files[]{...,asset->{_id,originalFilename}}},
        "medicalRecordShares": medicalRecords->medicalRecordShares[]{...}
    }`, { clientId }, { cache: "no-store" });
}

async function getAsset(assetId: string) {
    return serverClient.fetch(groq`*[_id==$assetId][0]{url,originalFilename,mimeType}`, { assetId }, { cache: "no-store" });;
}

function flattenAssetRefs(value: any): string[] {
    return (Array.isArray(value) ? value.flat(Infinity) : []).filter((item: unknown): item is string => typeof item === "string");;
}

async function streamAsset(assetId: string, fileName: string, download: boolean) {
    const asset = await getAsset(assetId);
    if (!asset?.url) return NextResponse.json({ error: "Medical image not found" }, { status: 404 });
    const upstream = await fetch(asset.url, { cache: "no-store" });
    if (!upstream.ok || !upstream.body) return NextResponse.json({ error: "Unable to retrieve medical image" }, { status: 502 });
    const safeName = fileName.replace(/[\r\n"]/g, "_");
    const headers = new Headers({
        "Content-Type": asset.mimeType || "application/dicom",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff"
    });
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) headers.set("Content-Length", contentLength);
    return new Response(upstream.body, { status: 200, headers });
}

const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++)c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1; table[n] = c >>> 0 }
    return table;
})();

function crc32(data: Buffer) {
    let crc = 0xffffffff;
    for (const byte of data) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
}

function createZip(entries: { name: string; data: Buffer }[]) {
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;
    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

    for (const entry of entries) {
        const name = Buffer.from(entry.name, "utf8");
        const data = entry.data;
        const crc = crc32(data);
        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0x0800, 6);
        local.writeUInt16LE(0, 8);
        local.writeUInt16LE(dosTime, 10);
        local.writeUInt16LE(dosDate, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(name.length, 26);
        local.writeUInt16LE(0, 28);
        localParts.push(local, name, data);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(0, 10);
        central.writeUInt16LE(dosTime, 12);
        central.writeUInt16LE(dosDate, 14);
        central.writeUInt32LE(crc, 16);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(name.length, 28);
        central.writeUInt16LE(0, 30);
        central.writeUInt16LE(0, 32);
        central.writeUInt16LE(0, 34);
        central.writeUInt16LE(0, 36);
        central.writeUInt32LE(0, 38);
        central.writeUInt32LE(offset, 42);
        centralParts.push(central, name);
        offset += local.length + name.length + data.length;
    }

    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(0, 4);
    end.writeUInt16LE(0, 6);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralSize, 12);
    end.writeUInt32LE(offset, 16);
    end.writeUInt16LE(0, 20);
    return Buffer.concat([...localParts, ...centralParts, end]);
}

function safeZipName(name: string) {
    return name.replace(/[\\/]+/g, "_").replace(/[\r\n"]/g, "_").trim() || "medical-image.dcm";
}

async function handlePublicShare(req: NextRequest, shareToken: string) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(shareToken)) return NextResponse.json({ error: "Invalid or expired share link" }, { status: 404 });
    const tokenHash = createHash("sha256").update(shareToken).digest("hex"), now = new Date().toISOString();
    const record = await serverClient.fetch(groq`*[_type=="clientType" && count(medicalRecords->medicalRecordShares[tokenHash==$tokenHash && revokedAt==null && expiresAt>$now])>0][0]{
        "shares": medicalRecords->medicalRecordShares[tokenHash==$tokenHash && revokedAt==null && expiresAt>$now]{
        assetId,fileName,recipient,expiresAt
        },
        "assetRefs":medicalRecords->mriImages[].files[].asset._ref
    }`, { tokenHash, now }, { cache: "no-store" });
    const refs = new Set(flattenAssetRefs(record?.assetRefs));
    const images = (record?.shares || []).filter((s: any) => s.assetId && refs.has(s.assetId)).reduce((a: any[], s: any) => {
        if (!a.some(x => x.assetId === s.assetId)) a.push({ assetId: s.assetId, fileName: s.fileName || "medical-image.dcm", expiresAt: s.expiresAt });
        return a;
    }, []);
    if (!images.length) return NextResponse.json({ error: "This share link is invalid, expired, or revoked" }, { status: 404 });
    const expiresAt = images.reduce((a: string, x: any) => Date.parse(x.expiresAt) < Date.parse(a) ? x.expiresAt : a, images[0].expiresAt);
    if (!req.nextUrl.searchParams.has("assetId") && !["1"].includes(req.nextUrl.searchParams.get("file") || "") && !["1"].includes(req.nextUrl.searchParams.get("download") || "") && !["1"].includes(req.nextUrl.searchParams.get("zip") || "")) {
        return NextResponse.json({ success: true, images: images.map(({ assetId, fileName }: any) => ({ assetId, fileName })), expiresAt });
    }
    if (req.nextUrl.searchParams.get("zip") === "1" || req.nextUrl.searchParams.get("download") === "zip") {
        const entries: { name: string; data: Buffer }[] = [], used = new Set<string>();
        for (const image of images) {
            const asset = await getAsset(image.assetId);
            if (!asset?.url) continue;
            const upstream = await fetch(asset.url, { cache: "no-store" });
            if (!upstream.ok) continue;
            const data = Buffer.from(await upstream.arrayBuffer()), original = safeZipName(image.fileName || asset.originalFilename || "medical-image.dcm");
            const ext = original.match(/(\.[^.]+)$/)?.[1] || "", base = original.replace(/(\.[^.]+)$/, "");
            let name = original, n = 2;
            while (used.has(name.toLowerCase())) name = `${base}_${n++}${ext}`;
            used.add(name.toLowerCase()); entries.push({ name, data });
        }
        if (!entries.length) return NextResponse.json({ error: "Unable to retrieve shared medical images" }, { status: 502 });
        const zip = createZip(entries);
        return new Response(zip, { status: 200, headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="shared-mri-images.zip"', "Content-Length": String(zip.length), "Cache-Control": "private, no-store, max-age=0" } });
    }
    const assetId = req.nextUrl.searchParams.get("assetId") || (images.length === 1 ? images[0].assetId : null);
    const selected = images.find((x: any) => x.assetId === assetId);
    if (!selected) return NextResponse.json({ error: "Image is not included in this share" }, { status: 404 });
    return streamAsset(selected.assetId, selected.fileName, req.nextUrl.searchParams.get("download") === "1");
}

export async function GET(req: NextRequest, context: RouteContext) {
    try {
        const shareToken = req.nextUrl.searchParams.get("shareToken");
        if (shareToken) return handlePublicShare(req, shareToken);

        const { clientId } = await context.params;
        const client = await getClient(clientId);
        if (!client?._id) return NextResponse.json({ error: "Client not found" }, { status: 404 });

        if (req.nextUrl.searchParams.get("shares") === "1") {
            const now = Date.now();
            const shares = (client.medicalRecordShares || [])
                .filter((share: any) => !share.revokedAt && Date.parse(share.expiresAt) > now)
                .map((share: any) => ({ _key: share._key, assetId: share.assetId, fileName: share.fileName, recipient: share.recipient, expiresAt: share.expiresAt }));
            return NextResponse.json({ success: true, shares });
        }

        if (!req.nextUrl.searchParams.has("assetId")) {
            return NextResponse.json({ success: true, clientName: client.clientName || "Client", mriImages: client.mriImages || [] });
        }

        const assetId = req.nextUrl.searchParams.get("assetId");
        if (!assetId || !assetId.startsWith("file-")) return NextResponse.json({ error: "Invalid or missing asset ID" }, { status: 400 });
        const assetRefs = (client.mriImages || []).flatMap((study: any) =>
            (study.files || []).map((file: any) => file.asset?._id).filter(Boolean)
        );
        if (!assetRefs.includes(assetId)) return NextResponse.json({ error: "Medical image not found for this client" }, { status: 404 });
        const asset = await getAsset(assetId);
        if (!asset?.url) return NextResponse.json({ error: "Medical image not found" }, { status: 404 });
        return streamAsset(assetId, asset.originalFilename || "medical-image.dcm", req.nextUrl.searchParams.get("download") === "1");
    } catch (error) {
        console.error("GET MRI ERROR", error);
        return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to retrieve MRI file" }, { status: 500 });
    }
}

export async function POST(req: NextRequest, context: RouteContext) {
    const uploadedAssetIds: string[] = [];
    try {
        const { clientId } = await context.params, client = await getClient(clientId);
        if (!client?._id) return NextResponse.json({ error: "Client not found" }, { status: 404 });
        if (!client.medicalRecordsId) return NextResponse.json({ error: "Medical records document not found for this client" }, { status: 404 });

        const formData = await req.formData(), files = formData.getAll("files").filter((v): v is File => v instanceof File && v.size > 0);
        if (!files.length) return NextResponse.json({ error: "No DICOM files were received" }, { status: 400 });
        if (files.some(f => !f.name.toLowerCase().endsWith(".dcm"))) return NextResponse.json({ error: "Only .dcm files are accepted" }, { status: 400 });
        if (files.reduce((n, f) => n + f.size, 0) > MAX_BATCH_BYTES) return NextResponse.json({ error: "Each upload batch must be 3 MB or less" }, { status: 413 });

        const uploadedFiles = [];
        for (const file of files) {
            const asset = await serverClient.assets.upload("file", Buffer.from(await file.arrayBuffer()), { filename: file.name, contentType: file.type || "application/dicom" });
            uploadedAssetIds.push(asset._id);
            uploadedFiles.push({ _key: randomUUID(), _type: "file", asset: { _type: "reference", _ref: asset._id } });
        }

        const titleValue = formData.get("title"), title = typeof titleValue === "string" && titleValue.trim() ? titleValue.trim().slice(0, 120) : "MRI Study";
        const requestedStudyKey = formData.get("studyKey");
        let studyKey: string;
        if (typeof requestedStudyKey === "string" && requestedStudyKey) {
            if (!(client.mriImages || []).some((s: any) => s._key === requestedStudyKey)) throw new Error("The MRI study being uploaded to could not be found.");
            studyKey = requestedStudyKey;
            await serverClient.patch(client.medicalRecordsId).append(`mriImages[_key=="${studyKey}"].files`, uploadedFiles).commit();
        } else {
            studyKey = randomUUID();
            await serverClient.patch(client.medicalRecordsId).setIfMissing({ mriImages: [] }).append("mriImages", [{ _key: studyKey, _type: "object", title, uploadedAt: new Date().toISOString(), files: uploadedFiles }]).commit();
        }
        return NextResponse.json({ success: true, studyKey, uploadedCount: uploadedFiles.length }, { status: 201 });
    } catch (error) {
        console.error("MRI UPLOAD ERROR", error);
        await Promise.all(uploadedAssetIds.map(id => serverClient.delete(id).catch(e => console.error("MRI ASSET CLEANUP ERROR", e))));
        return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to upload MRI files" }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
    try {
        const { clientId } = await context.params, client = await getClient(clientId);
        if (!client?._id) return NextResponse.json({ error: "Client not found" }, { status: 404 });
        const medicalRecordsId = typeof client.medicalRecordsId === "string" ? client.medicalRecordsId : "";
        if (!medicalRecordsId) return NextResponse.json({ error: "Medical records document not found" }, { status: 404 });
        const body = await req.json(), shares = client.medicalRecordShares || [], now = new Date().toISOString();
        if (body.action === "shareMultiple") {
            const recipient = typeof body.recipient === "string" ? body.recipient.trim().slice(0, 200) : "";
            if (!recipient) return NextResponse.json({ error: "Recipient is required" }, { status: 400 });
            if (shares.some((s: any) => (s.recipient || "").trim().toLowerCase() === recipient.toLowerCase() && !s.revokedAt && Date.parse(s.expiresAt) > Date.now())) return NextResponse.json({ error: "This recipient already has an active share link" }, { status: 409 });
            const ids = Array.from(new Set(Array.isArray(body.assetIds) ? body.assetIds : []));
            if (!ids.length || ids.length > 100 || ids.some((id: any) => typeof id !== "string" || !id.startsWith("file-"))) return NextResponse.json({ error: "Select between 1 and 100 valid MRI images" }, { status: 400 });
            const files = (client.mriImages || []).flatMap((s: any) => s.files || []), selected = ids.map(id => files.find((f: any) => f.asset?._id === id));
            if (selected.some((f: any) => !f)) return NextResponse.json({ error: "One or more selected images were not found for this client" }, { status: 404 });
            const shareToken = randomBytes(32).toString("base64url"), tokenHash = createHash("sha256").update(shareToken).digest("hex"), expiresAt = new Date(Date.now() + SHARE_EXPIRY_DAYS * 86400000).toISOString();
            const added = selected.map((f: any) => ({ _key: randomUUID(), _type: "medicalRecordShare", assetId: f.asset._id, fileName: f.asset.originalFilename || "medical-image.dcm", recipient, tokenHash, createdAt: now, expiresAt, revokedAt: null }));
            await serverClient.patch(medicalRecordsId).setIfMissing({ medicalRecordShares: [] }).append("medicalRecordShares", added).set({ updatedAt: now }).commit();
            const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/+$/, "");
            return NextResponse.json({ success: true, shareUrl: `${baseUrl}/medicalRecord/${shareToken}`, expiresAt, shares: added.map(({ _key, assetId, fileName, recipient }: any) => ({ _key, assetId, fileName, recipient, expiresAt })) });
        }
        if (body.action === "revoke") {
            if (!body.shareKey) return NextResponse.json({ error: "Missing share key" }, { status: 400 });
            const selected = shares.find((s: any) => s._key === body.shareKey);
            if (!selected) return NextResponse.json({ error: "Share link not found" }, { status: 404 });
            await serverClient.patch(medicalRecordsId)
                .unset([`medicalRecordShares[tokenHash=="${selected.tokenHash}"]`])
                .set({ updatedAt: now })
                .commit();
            return NextResponse.json({ success: true });
        }
        return NextResponse.json({ error: "Invalid share action" }, { status: 400 });
    } catch (error) {
        console.error("MRI SHARE ERROR", error);
        return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to update image sharing" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
    try {
        const { clientId } = await context.params;
        const client = await getClient(clientId);
        if (!client?._id) return NextResponse.json({ error: "Client not found" }, { status: 404 });

        const body = await req.json() as { studyKey?: string };
        if (!body.studyKey) return NextResponse.json({ error: "Missing study key" }, { status: 400 });

        const studies = Array.isArray(client.mriImages) ? client.mriImages : [];
        const study = studies.find((item: any) => item._key === body.studyKey);
        if (!study) return NextResponse.json({ error: "MRI study not found" }, { status: 404 });

        const assetIds: string[] = Array.from(new Set<string>((study.files || []).map((file: any) => file.asset?._id).filter((id: unknown): id is string => typeof id === "string" && id.length > 0)));
        const now = new Date().toISOString();
        const remainingStudies = studies.filter((item: any) => item._key !== body.studyKey);
        const currentShares = Array.isArray(client.medicalRecordShares) ? client.medicalRecordShares : [];
        const updatedShares = currentShares.map((share: any) =>
            assetIds.includes(share.assetId) && !share.revokedAt ? { ...share, revokedAt: now } : share
        );

        await serverClient.patch(client._id).set({ mriImages: remainingStudies, medicalRecordShares: updatedShares }).commit();

        for (const assetId of assetIds) {
            try {
                const referenceCount = await serverClient.fetch(groq`count(*[references($assetId)])`, { assetId });
                if (referenceCount === 0) await serverClient.delete(assetId);
            } catch (error) {
                console.error("MRI ASSET CLEANUP ERROR", assetId, error);
            }
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("DELETE MRI STUDY ERROR", error);
        return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to remove MRI study" }, { status: 500 });
    }
}
