"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import DicomViewer from "../../../components/dicomViewer";

type MriFile = { _key: string; asset?: { _id: string; originalFilename?: string; mimeType?: string; size?: number } };
type MriImageGroup = { _key: string; title?: string; uploadedAt?: string; files?: MriFile[] };
type MedicalRecordShare = { _key: string; assetId: string; fileName: string; recipient?: string; expiresAt: string };

function formatFileSize(size?: number) {
  if (!size) return "";
  return size < 1024 * 1024 ? `${(size / 1024).toFixed(0)} KB` : `${(size / (1024 * 1024)).toFixed(2)} MB`;
}
function cleanFileName(fileName: string) {
  return fileName.substring(fileName.lastIndexOf("/") + 1);
}

export default function MedicalRecordsPage({ params }: { params: Promise<{ clientId: string }> }) {
  const resolved = use(params);
  const clientId = decodeURIComponent(resolved.clientId);
  const apiUrl = `/api/portal/${encodeURIComponent(clientId)}/medicalRecords`;
  const storageKey = `medical-record-share:${clientId}`;

  const [clientName, setClientName] = useState("Client");
  const [images, setImages] = useState<MriImageGroup[]>([]);
  const [shares, setShares] = useState<MedicalRecordShare[]>([]);
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>([]);
  const [recipient, setRecipient] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [shareExpiresAt, setShareExpiresAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [selectedFile, setSelectedFile] = useState<{ url: string; name: string } | null>(null);

  async function loadMedicalRecords() {
    const [ir, sr] = await Promise.all([fetch(apiUrl, { cache: "no-store" }), fetch(`${apiUrl}?shares=1`, { cache: "no-store" })]);
    const [id, sd] = await Promise.all([ir.json(), sr.json()]);
    if (!ir.ok) throw new Error(id.error || "Unable to load medical records");
    if (!sr.ok) throw new Error(sd.error || "Unable to load share information");
    setClientName(id.clientName || "Client");
    setImages(Array.isArray(id.mriImages) ? id.mriImages : []);
    setShares(Array.isArray(sd.shares) ? sd.shares : []);
  }

  useEffect(() => {
    let cancelled = false;
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        const data = JSON.parse(saved) as { shareUrl?: string; shareExpiresAt?: string; recipient?: string };
        if (data.shareUrl) setShareUrl(data.shareUrl);
        if (data.shareExpiresAt) setShareExpiresAt(data.shareExpiresAt);
        if (data.recipient) setRecipient(data.recipient);
      }
    } catch {
      sessionStorage.removeItem(storageKey);
    }
    (async () => {
      try {
        await loadMedicalRecords();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Unable to load medical records");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  useEffect(() => {
    if (shareUrl) {
      sessionStorage.setItem(storageKey, JSON.stringify({ shareUrl, shareExpiresAt, recipient }));
    }
  }, [shareUrl, shareExpiresAt, recipient, storageKey]);

  function clearSavedShare() {
    setShareUrl("");
    setShareExpiresAt("");
    sessionStorage.removeItem(storageKey);
  }

  function toggleImageSelection(id: string) {
    setSelectedAssetIds((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  }

  async function handleShareSelected() {
    const assetIds = selectedAssetIds;
    if (!assetIds.length) {
      setError("Select at least one MRI image to share.");
      return;
    }
    if (!recipient.trim()) {
      setError("Enter a recipient before creating the share link.");
      return;
    }
    setSharing(true);
    setError("");
    try {
      const res = await fetch(apiUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "shareMultiple", assetIds, recipient: recipient.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to create share link");
      if (!data.shareUrl) throw new Error("No share URL was returned.");
      const expiresAt = data.expiresAt || data.shares?.[0]?.expiresAt || "";
      setShareUrl(data.shareUrl);
      setShareExpiresAt(expiresAt);
      sessionStorage.setItem(storageKey, JSON.stringify({ shareUrl: data.shareUrl, shareExpiresAt: expiresAt, recipient: recipient.trim() }));
      await loadMedicalRecords();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create share link");
    } finally {
      setSharing(false);
    }
  }

  async function revokeShare(shareKey: string, recipientName: string) {
    if (!shareKey || !window.confirm(`Revoke access for ${recipientName}?`)) return;
    setRevoking(true);
    setError("");
    try {
      const res = await fetch(apiUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke", shareKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to revoke share link");
      if (recipientName.trim().toLowerCase() === recipient.trim().toLowerCase()) clearSavedShare();
      await loadMedicalRecords();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to revoke share link");
    } finally {
      setRevoking(false);
    }
  }

  async function handleCopy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      alert("Share link copied.");
    } catch {
      alert("Unable to copy the link. Please copy it manually.");
    }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center">Loading medical records...</main>;

  const allAssetIds = images.flatMap((image) => (image.files || []).map((file) => file.asset?._id).filter((id): id is string => Boolean(id)));
  const validSelected = selectedAssetIds.filter((id) => allAssetIds.includes(id));
  const recipientShares = Object.values(
    shares.reduce<Record<string, { recipient: string; shares: MedicalRecordShare[]; expiresAt: string }>>((groups, share) => {
      const name = share.recipient?.trim() || "Unspecified recipient";
      const key = name.toLowerCase();
      if (!groups[key]) groups[key] = { recipient: name, shares: [], expiresAt: share.expiresAt };
      groups[key].shares.push(share);
      if (share.expiresAt && (!groups[key].expiresAt || new Date(share.expiresAt) > new Date(groups[key].expiresAt))) groups[key].expiresAt = share.expiresAt;
      return groups;
    }, {}),
  );
  const visibleRecipientShares = recipientShares.filter((group) => !shareUrl || group.recipient.toLowerCase() !== recipient.trim().toLowerCase());

  return (
    <main className="relative min-h-screen bg-white font-medium md:flex md:items-start md:justify-center md:bg-[url('https://res.cloudinary.com/dre1b2zmh/image/upload/v1781392342/goclegal/background_image_two.webp')] md:bg-cover md:bg-center md:p-8">
      <div className="absolute inset-0 hidden bg-[#00305bcf] md:block" />
      <div className="relative z-10 mx-auto w-full max-w-7xl rounded-none bg-white p-4 shadow-none md:rounded-xl md:bg-white/95 md:p-8 md:shadow-xl md:backdrop-blur-sm">
        <Link
          href={`/portal/${encodeURIComponent(clientId)}`}
          className="mb-5 inline-flex cursor-pointer items-center justify-center rounded bg-linear-to-r from-[#00305b] to-[#004c8f] px-5 py-3 font-montserrat font-medium text-white shadow-[0_0px_10px_rgba(0,0,0,0.3)] gradient-animate"
        >
          ← Client Profile
        </Link>
        <h1 className="text-center text-3xl font-bold text-[#00305b]">Medical Records</h1>
        <div className="mb-8 text-center font-montserrat text-gray-500">{clientName}</div>

        <div className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-montserrat font-semibold text-slate-800">MRI Images</h2>
            <div className="flex flex-wrap gap-2">
              {allAssetIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedAssetIds(validSelected.length === allAssetIds.length ? [] : allAssetIds)}
                  className="rounded-md border border-slate-300 px-4 py-2.5 font-montserrat text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {validSelected.length === allAssetIds.length ? "Deselect All" : "Select All"}
                </button>
              )}
              {validSelected.length > 0 && (
                <>
                  <input
                    type="text"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder="Recipient (name or email)"
                    aria-label="Share recipient"
                    className="min-w-[220px] rounded-md border border-slate-300 px-4 py-2.5 font-montserrat text-sm text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={handleShareSelected}
                    disabled={sharing}
                    className="rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:opacity-50"
                  >
                    {sharing ? "Please wait..." : `Share Selected (${validSelected.length})`}
                  </button>
                </>
              )}
            </div>
          </div>
          <p className="mt-1 font-montserrat text-gray-500">Select MRI images to create one share link, or view an individual image.</p>
        </div>

        {error && <div className="mb-5 rounded-md border border-red-200 bg-red-50 p-4 font-montserrat text-red-700">{error}</div>}

        {(shareUrl || visibleRecipientShares.length > 0) && (
          <div className="mb-6 space-y-3">
            {shareUrl && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="font-montserrat font-semibold text-[#00305b]">Share link ready</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="font-montserrat text-sm text-gray-500">
                    <p>
                      Recipient: <span className="font-semibold text-[#00305b]">{recipient}</span>
                    </p>
                    {shareExpiresAt && <p className="mt-1">Expires {new Date(shareExpiresAt).toLocaleString()}.</p>}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => handleCopy(shareUrl)} className="rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white hover:bg-[#004c8f]">
                      Copy Link
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const shareKey = shares.find((s) => s.recipient?.trim().toLowerCase() === recipient.trim().toLowerCase())?._key;
                        if (shareKey) void revokeShare(shareKey, recipient);
                      }}
                      className="rounded-md border border-slate-400 px-4 py-2.5 font-montserrat text-sm font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Revoke Link
                    </button>
                  </div>
                </div>
              </div>
            )}

            {visibleRecipientShares.map((group) => (
              <div key={group.shares[0]._key} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-montserrat font-semibold text-[#00305b]">{group.recipient}</p>
                    <p className="mt-1 font-montserrat text-sm text-gray-500">
                      {group.shares.length} shared MRI image{group.shares.length === 1 ? "" : "s"}
                    </p>
                    {group.expiresAt && <p className="mt-1 font-montserrat text-sm text-gray-500">Share link expires {new Date(group.expiresAt).toLocaleString()}.</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => void revokeShare(group.shares[0]._key, group.recipient)}
                    className="rounded-md border border-slate-400 px-4 py-2.5 font-montserrat text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Revoke Link
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {images.length === 0 ? (
          <div className="rounded-lg border bg-gray-50 p-5 font-montserrat text-gray-500">No MRI images uploaded yet.</div>
        ) : (
          <div className="space-y-5">
            {images.map((image) => (
              <section key={image._key} className="rounded-lg border bg-gray-50 p-5">
                <div className="mb-4">
                  <h3 className="text-2xl font-bold text-[#00305b]">{image.title || "MRI Images"}</h3>
                  <p className="mt-1 font-montserrat text-gray-500">{image.uploadedAt ? `Uploaded ${new Date(image.uploadedAt).toLocaleDateString()}` : ""}</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(image.files || []).map((file) => {
                    const assetId = file.asset?._id;
                    if (!assetId) return null;
                    const fileName = cleanFileName(file.asset?.originalFilename || "image.dcm");
                    const isSelected = selectedAssetIds.includes(assetId);
                    const fileUrl = `${apiUrl}?assetId=${encodeURIComponent(assetId)}`;
                    return (
                      <div key={file._key} className={`rounded-md border bg-white p-4 ${isSelected ? "border-[#00305b] ring-1 ring-[#00305b]" : ""}`}>
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex min-w-0 cursor-pointer items-start gap-2">
                            <input type="checkbox" checked={isSelected} onChange={() => toggleImageSelection(assetId)} className="mt-1 h-4 w-4 shrink-0 accent-[#00305b]" />
                            <span className="break-all text-lg font-semibold text-[#00305b]">{fileName}</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setSelectedFile({ url: fileUrl, name: fileName })}
                            className="shrink-0 rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f]"
                          >
                            View
                          </button>
                        </div>
                        <div className="mt-2 font-montserrat text-gray-500">{formatFileSize(file.asset?.size)} DICOM image</div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {selectedFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedFile(null);
          }}
        >
          <div className="flex max-h-[95vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div className="min-w-0">
                <h3 className="break-all font-montserrat text-lg font-semibold text-[#00305b]">{selectedFile.name}</h3>
                <p className="mt-1 font-montserrat text-gray-500">DICOM medical image viewer</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                className="shrink-0 rounded bg-linear-to-r from-[#00305b] to-[#004c8f] px-4 py-2.5 font-montserrat text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
              >
                Close
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-4">
              <DicomViewer files={[selectedFile]} />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
