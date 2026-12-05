import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createHash } from "node:crypto";
import { groq } from "next-sanity";
import DicomViewer from "../../components/dicomViewer";
import { serverClient } from "@/sanity/serverClient";
import Image from "next/image";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shared Medical Record | GOC Legal", robots: { index: false, follow: false } };

function flattenAssetRefs(value: any): string[] {
  return (Array.isArray(value) ? value.flat(Infinity) : []).filter((item: unknown): item is string => typeof item === "string");
}

export default async function SharedMedicalRecordPage({ params }: { params: Promise<{ shareToken: string }> }) {
  const { shareToken } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(shareToken)) notFound();
  const tokenHash = createHash("sha256").update(shareToken).digest("hex");
  const now = new Date().toISOString();
  const record = await serverClient.fetch(
    groq`*[_type=="clientType" && count(medicalRecords->medicalRecordShares[tokenHash==$tokenHash && revokedAt==null && expiresAt>$now])>0][0]{
      "shares": medicalRecords->medicalRecordShares[tokenHash==$tokenHash && revokedAt==null && expiresAt>$now]{assetId,fileName,recipient,expiresAt},
      "assetRefs": medicalRecords->mriImages[].files[].asset._ref
    }`,
    { tokenHash, now },
    { cache: "no-store" },
  );
  const assetRefs = new Set(flattenAssetRefs(record?.assetRefs));
  const images = (record?.shares || [])
    .filter((share: any) => share?.assetId && assetRefs.has(share.assetId))
    .reduce((list: any[], share: any) => {
      if (!list.some((item) => item.assetId === share.assetId)) list.push({ assetId: share.assetId, fileName: share.fileName || "medical-image.dcm", expiresAt: share.expiresAt });
      return list;
    }, []);
  if (!images.length) notFound();
  const expiresAt = images.reduce((earliest: string, image: any) => (Date.parse(image.expiresAt) < Date.parse(earliest) ? image.expiresAt : earliest), images[0].expiresAt);
  const recipient = record?.shares?.[0]?.recipient || "Recipient";
  const apiUrl = `/api/portal/share/medicalRecords?shareToken=${encodeURIComponent(shareToken)}`;
  const viewerFiles = images.map((image: any) => ({ url: `${apiUrl}&assetId=${encodeURIComponent(image.assetId)}&file=1`, name: image.fileName }));
  return (
    <main className="relative min-h-screen bg-white font-medium md:flex md:items-start md:justify-center md:bg-[url('https://res.cloudinary.com/dre1b2zmh/image/upload/v1781392342/goclegal/background_image_two.webp')] md:bg-cover md:bg-center md:p-8">
      <div className="absolute inset-0 hidden bg-[#00305bcf] md:block" />
      <div className="relative z-10 mx-auto w-full max-w-7xl rounded-none bg-white p-4 shadow-none md:rounded-xl md:bg-white/95 md:p-8 md:shadow-xl md:backdrop-blur-sm">
        <div className="mb-7 flex justify-center">
          <Image src="/blue-logo.png" alt="GOC Legal" width={192} height={80} className="h-auto w-48 object-contain" priority />
        </div>
        <h1 className="text-center text-3xl font-bold text-[#00305b]">Shared Medical Record</h1>
        <div className="mb-5 mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-gray-50 p-5">
          <div className="min-w-0">
            <p className="font-montserrat text-sm text-gray-500">
              You have been granted access to {images.length === 1 ? "this individual medical image." : `${images.length} selected medical images.`}
            </p>
            <p className="mt-2 font-montserrat text-sm text-gray-500">
              Shared with: <span className="font-semibold text-[#00305b]">{recipient}</span>
            </p>
            <div className="mt-2 text-2xl font-bold text-[#00305b]">{images.length} MRI Images</div>
            <div className="mt-1 font-montserrat text-sm text-gray-500">Link expires {new Date(expiresAt).toLocaleString()}.</div>
          </div>
          <a
            href={`${apiUrl}&zip=1`}
            className="inline-flex shrink-0 items-center justify-center rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f]"
          >
            Download ZIP
          </a>
        </div>
        <div className="min-h-[550px] overflow-hidden rounded-lg border bg-slate-100 p-4">
          <DicomViewer files={viewerFiles} />
        </div>
      </div>
    </main>
  );
}
