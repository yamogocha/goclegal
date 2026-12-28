"use client";
import Link from "next/link";
import { use, useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import posthog from "posthog-js";
export default function ClientProfilePage({ params }: { params: Promise<{ clientId: string }> }) {
  const resolved = use(params);
  const clientId = decodeURIComponent(resolved.clientId);
  const [clientData, setClientData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [mriUploading, setMriUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mriInputRef = useRef<HTMLInputElement>(null);
  const [resendingIntake, setResendingIntake] = useState(false);
  const [resendingInterrogatories, setResendingInterrogatories] = useState(false);
  const [sendingReview, setSendingReview] = useState(false);
  const router = useRouter();
  async function loadClient() {
    const res = await fetch(`/api/portal/${encodeURIComponent(clientId)}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Unable to load client");
    setClientData(data);
  }
  useEffect(() => {
    async function load() {
      try {
        await loadClient();
      } catch (error) {
        console.error("LOAD CLIENT ERROR", error);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [clientId]);
  async function handleInterrogatoriesUpload(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/portal/${encodeURIComponent(clientId)}`, { method: "POST", body: formData });
      const data = await res.json();
      if (res.ok && data.redirectTo) {
        posthog.capture("interrogatories_uploaded");
        router.replace(data.redirectTo);
        return;
      }
      alert(data.error || "Unable to add interrogatories");
    } catch (error) {
      console.error("UPLOAD ERROR", error);
      alert("Unable to add interrogatories");
    } finally {
      setUploading(false);
      input.value = "";
    }
  }
  async function handleMriUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const files = Array.from(input.files || []).filter((file) => file.name.toLowerCase().endsWith(".dcm") && file.size > 0);
    if (!files.length) {
      alert("The selected folder does not contain any .dcm files.");
      input.value = "";
      return;
    }

    const MAX_BATCH_BYTES = 3 * 1024 * 1024;
    if (files.some((file) => file.size > MAX_BATCH_BYTES)) {
      alert("One or more DICOM files exceed the 3 MB per-file upload limit.");
      input.value = "";
      return;
    }

    const batches: File[][] = [];
    let batch: File[] = [];
    let batchSize = 0;

    for (const file of files) {
      if (batch.length && batchSize + file.size > MAX_BATCH_BYTES) {
        batches.push(batch);
        batch = [];
        batchSize = 0;
      }
      batch.push(file);
      batchSize += file.size;
    }
    if (batch.length) batches.push(batch);

    const folderName = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath?.split("/")[0];
    const title = folderName || "MRI Study";
    let studyKey: string | undefined;
    let uploadedCount = 0;

    setMriUploading(true);

    try {
      for (let i = 0; i < batches.length; i++) {
        const formData = new FormData();
        batches[i].forEach((file) => formData.append("files", file));
        formData.append("title", title);
        if (studyKey) formData.append("studyKey", studyKey);

        const res = await fetch(`/api/portal/${encodeURIComponent(clientId)}/medicalRecords`, {
          method: "POST",
          body: formData,
        });

        const responseText = await res.text();
        let data: any;

        try {
          data = JSON.parse(responseText);
        } catch {
          throw new Error(`MRI API returned non-JSON (${res.status}): ${responseText.slice(0, 500)}`);
        }

        if (!res.ok) {
          throw new Error(data.error || `Upload failed at batch ${i + 1}`);
        }

        studyKey = data.studyKey;
        uploadedCount += batches[i].length;
      }

      posthog.capture("mri_study_uploaded", { file_count: uploadedCount, batch_count: batches.length });
      await loadClient();
      alert(`Successfully uploaded ${uploadedCount} DICOM images in one MRI study.`);
    } catch (error) {
      console.error("MRI FOLDER UPLOAD ERROR", error);

      if (studyKey) {
        try {
          await fetch(`/api/portal/${encodeURIComponent(clientId)}/medicalRecords`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ studyKey }),
          });
        } catch (cleanupError) {
          console.error("MRI UPLOAD CLEANUP ERROR", cleanupError);
        }
      }

      alert(error instanceof Error ? error.message : "Unable to upload MRI folder.");
      await loadClient().catch(console.error);
    } finally {
      setMriUploading(false);
      input.value = "";
    }
  }
  async function handleResendIntake() {
    setResendingIntake(true);
    try {
      const res = await fetch(`/api/portal/${encodeURIComponent(clientId)}`, { method: "PATCH" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to resend intake link");
      posthog.capture("intake_link_resent");
      alert("Intake link successfully sent to the client.");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Unable to resend intake link");
    } finally {
      setResendingIntake(false);
    }
  }
  async function handleResendInterrogatories() {
    setResendingInterrogatories(true);
    try {
      const res = await fetch(`/api/portal/${encodeURIComponent(clientId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "interrogatories" }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to resend interrogatories link");
      posthog.capture("interrogatories_link_resent");
      alert("Interrogatories link successfully sent to the client.");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Unable to resend interrogatories link");
    } finally {
      setResendingInterrogatories(false);
    }
  }
  async function handleSendReview() {
    if (!confirm(`Send a Google review request SMS to ${clientName}?`)) return;
    setSendingReview(true);
    try {
      const res = await fetch(`/api/portal/${encodeURIComponent(clientId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "google_review" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to send review SMS");
      posthog.capture("review_request_sent");
      alert("Google review SMS successfully sent.");
    } catch (error) {
      alert(error instanceof Error ? error.message : "Unable to send review SMS");
    } finally {
      setSendingReview(false);
    }
  }
  if (loading) return <main className="flex min-h-screen items-center justify-center">Loading...</main>;
  if (!clientData?._id) return <main className="p-8">Client not found.</main>;
  const clientName = clientData.clientName || "Unknown Client";
  const hasInterrogatories = !!clientData.interrogatory;
  const interrogatoryHref = `/portal/${encodeURIComponent(clientId)}/interrogatories`;
  const medicalRecordsHref = `/portal/${encodeURIComponent(clientId)}/medicalRecords`;
  return (
    <main className="relative min-h-screen bg-white font-medium md:flex md:items-start md:justify-center md:bg-[url('https://res.cloudinary.com/dre1b2zmh/image/upload/v1781392342/goclegal/background_image_two.webp')] md:bg-cover md:bg-center md:p-8">
      <div className="absolute inset-0 hidden bg-[#00305bcf] md:block" />
      <div className="relative z-10 mx-auto w-full max-w-7xl rounded-none bg-white p-4 shadow-none md:rounded-xl md:bg-white/95 md:p-8 md:shadow-xl md:backdrop-blur-sm">
        <Link
          href="/portal"
          className="mb-5 inline-flex cursor-pointer items-center justify-center rounded bg-linear-to-r from-[#00305b] to-[#004c8f] px-5 py-3 font-montserrat font-medium text-white shadow-[0_0px_10px_rgba(0,0,0,0.3)] gradient-animate"
        >
          ← Dashboard
        </Link>
        <h1 className="text-center text-3xl font-bold text-[#00305b]">{clientName}</h1>
        <div className="mb-8 text-center font-montserrat text-gray-500">{clientData.clientPhone}</div>
        <h2 className="mb-4 font-montserrat font-semibold text-slate-800">Client Tools</h2>
        <div className="grid items-stretch gap-4 md:grid-cols-3">
          <div className="flex h-full items-center justify-between gap-4 rounded-lg border p-5 transition hover:bg-gray-50">
            <Link href={`/portal/${encodeURIComponent(clientId)}/signUp`} className="flex min-w-0 flex-1 flex-col justify-center">
              <div className="text-2xl font-bold text-[#00305b]">Client Sign-Up</div>
              <div className="mt-1 font-montserrat text-gray-500">Client intake portal.</div>
            </Link>
            <button
              type="button"
              onClick={handleResendIntake}
              disabled={resendingIntake}
              className="shrink-0 cursor-pointer rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {resendingIntake ? "Sending..." : "Resend"}
            </button>
          </div>
          <Link href={`/portal/${encodeURIComponent(clientId)}/notices`} className="flex h-full flex-col justify-center rounded-lg border p-5 transition hover:bg-gray-50">
            <div className="text-2xl font-bold text-[#00305b]">Notices</div>
            <div className="mt-1 font-montserrat text-gray-500">Generate and download client notices.</div>
          </Link>
          {hasInterrogatories ? (
            <div className="flex h-full items-center justify-between gap-4 rounded-lg border p-5 transition hover:bg-gray-50">
              <Link href={interrogatoryHref} className="flex min-w-0 flex-1 flex-col justify-center">
                <div className="text-2xl font-bold text-[#00305b]">Interrogatories</div>
                <div className="mt-1 font-montserrat text-gray-500">Review and manage responses.</div>
              </Link>
              <button
                type="button"
                onClick={handleResendInterrogatories}
                disabled={resendingInterrogatories}
                className="shrink-0 cursor-pointer rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resendingInterrogatories ? "Sending..." : "Resend"}
              </button>
            </div>
          ) : (
            <div className="flex h-full items-center justify-between gap-4 rounded-lg border bg-gray-50 p-5">
              <div>
                <div className="text-2xl font-bold text-[#00305b]">Interrogatories</div>
                <div className="mt-1 font-montserrat text-gray-500">Upload and send the client a secure questionnaire link.</div>
              </div>
              <input ref={fileInputRef} type="file" accept="application/pdf" className="hidden" onChange={handleInterrogatoriesUpload} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="shrink-0 cursor-pointer rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? "Sending..." : "Upload"}
              </button>
            </div>
          )}
          <div className="flex h-full items-center justify-between gap-4 rounded-lg border bg-gray-50 p-5">
            <Link href={medicalRecordsHref} className="flex min-w-0 flex-1 flex-col justify-center">
              <div className="text-2xl font-bold text-[#00305b]">Medical Records</div>
              <div className="mt-1 font-montserrat text-gray-500">View and manage individual MRI images.</div>
            </Link>
            <input
              ref={(el) => {
                mriInputRef.current = el;
                el?.setAttribute("webkitdirectory", "");
                el?.setAttribute("directory", "");
              }}
              type="file"
              multiple
              accept=".dcm,application/dicom,application/octet-stream"
              className="hidden"
              onChange={handleMriUpload}
            />
            <button
              type="button"
              onClick={() => mriInputRef.current?.click()}
              disabled={mriUploading}
              className="shrink-0 cursor-pointer rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {mriUploading ? "Uploading..." : "Upload"}
            </button>
          </div>
          <div className="flex h-full items-center justify-between gap-4 rounded-lg border p-5 transition hover:bg-gray-50">
            <div className="min-w-0 flex-1">
              <div className="text-2xl font-bold text-[#00305b]">Google Review</div>
              <div className="mt-1 font-montserrat text-gray-500">Send the client a Google review request.</div>
            </div>
            <button
              type="button"
              onClick={handleSendReview}
              disabled={sendingReview}
              className="shrink-0 cursor-pointer rounded-md bg-[#00305b] px-4 py-2.5 font-montserrat text-sm font-semibold text-white transition hover:bg-[#004c8f] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sendingReview ? "Sending..." : "Send"}
            </button>
          </div>
        </div>
        <h2 className="mb-4 mt-10 font-montserrat font-semibold text-slate-800">Coming Soon</h2>
        <div className="grid items-stretch gap-4 md:grid-cols-3">
          {["Demands", "Settlement", "Expenses", "Liens"].map((item) => (
            <div key={item} className="flex h-full flex-col justify-center rounded-lg border bg-gray-50 p-5 opacity-70">
              <div className="text-2xl font-bold text-[#00305b]">{item}</div>
              <div className="mt-1 font-montserrat text-gray-500">Coming soon.</div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
