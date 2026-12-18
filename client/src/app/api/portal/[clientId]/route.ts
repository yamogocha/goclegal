
import { NextRequest, NextResponse } from "next/server";
import { groq } from "next-sanity";
import {
    detectInterrogatoryType,
    loadFormInterrogatoryPdfQuestions,
    loadSpecialInterrogatoryPdfQuestions,
} from "@/lib/pdfToDocx";
import { sendSms } from "@/lib/communication";
import { serverClient } from "@/sanity/serverClient";
import crypto from "crypto";

// Load client, referenced medical records, and interrogatory.
export async function GET(
    req: NextRequest,
    context: { params: Promise<{ clientId: string }> }
) {
    try {
        const { clientId } = await context.params;
        const decodedClientId = decodeURIComponent(clientId);

        const data = await serverClient.fetch(
            groq`*[_type == "clientType" && (_id == $clientId || clientId == $clientId)][0]{
        _id,
        clientId,
        clientName,
        clientPhone,
        clientEmail,
        clientAccessToken,
        "clientPortalCode": coalesce(portalShortCode, clientPortalCode),
        intakeStatus,
        clientAutoInsurance,
        clientPolicyNumber,
        clientClaimNumber,
        clientHealthInsurance,
        clientHealthInsuranceMemberNumber,
        "medicalRecordsId": medicalRecords->_id,
        "injuries": medicalRecords->injuries,
        "medicalCare": medicalRecords->medicalCare,
        "medicalProvider": medicalRecords->medicalProvider,
        "medicalRecordFiles": medicalRecords->medicalRecordFiles[]{
          _key,
          "asset": asset->{_id, originalFilename, mimeType, size}
        },
        "medicalRecordShares": medicalRecords->medicalRecordShares[]{
          _key,
          _type,
          assetId,
          fileName,
          tokenHash,
          createdAt,
          expiresAt,
          revokedAt
        },
        collisionLocation,
        collisionDate,
        collisionDescription,
        policeDepartment,
        policeReportNumber,
        defendantName,
        defendantInsurance,
        defendantAdjuster,
        defendantPolicyNumber,
        defendantClaimNumber,
        clientPronoun,
        collisionTime,
        defendantCdl,
        defendantDob,
        defendantEmail,
        defendantAddress,
        defendantInsuranceEmail,
        defendantInsuranceAddress,
        uberReferenceNumber,
        "interrogatory": *[_type == "interrogatory" && client._ref == ^._id][0]{
          _id,
          caseNumber,
          status,
          interrogatoryType,
          "clientId": client._ref
        },
        "mriImages": medicalRecords->mriImages[]{
          _key,
          title,
          uploadedAt,
          files[]{
            _key,
            "asset": asset->{_id, originalFilename, mimeType, size}
          }
        }
      }`,
            { clientId: decodedClientId },
            { perspective: "published" }
        );

        if (!data) {
            return NextResponse.json({ error: "Client not found" }, { status: 404 });
        }

        return NextResponse.json(data);
    } catch (e: unknown) {
        console.error("LOAD CLIENT ERROR", e);
        return NextResponse.json(
            { error: e instanceof Error ? e.message : "Unable to load client" },
            { status: 500 }
        );
    }
}

// Add interrogatories and send the client a secure questionnaire link.
export async function POST(
    req: Request,
    context: { params: Promise<{ clientId: string }> }
) {
    try {
        const { clientId } = await context.params;
        const decodedClientId = decodeURIComponent(clientId);

        const existingClient = await serverClient.fetch(
            groq`*[_type == "clientType" && (_id == $clientId || clientId == $clientId)][0]{
        _id,
        clientId,
        clientName,
        clientPhone,
        clientAccessToken,
        "clientPortalCode": coalesce(portalShortCode, clientPortalCode)
      }`,
            { clientId: decodedClientId }
        );

        if (!existingClient) {
            return NextResponse.json({ error: "Client not found" }, { status: 404 });
        }
        if (!existingClient.clientAccessToken) {
            return NextResponse.json({ error: "Client access token is missing" }, { status: 400 });
        }
        if (!existingClient.clientPortalCode) {
            return NextResponse.json({ error: "Client portal code is missing" }, { status: 400 });
        }
        if (!existingClient.clientPhone) {
            return NextResponse.json({ error: "Client phone number is missing" }, { status: 400 });
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;

        if (!file) {
            return NextResponse.json({ error: "No PDF uploaded" }, { status: 400 });
        }
        if (file.type !== "application/pdf") {
            return NextResponse.json({ error: "Only PDF interrogatories are supported" }, { status: 400 });
        }

        const buffer = await file.arrayBuffer();
        const interrogatoryType = await detectInterrogatoryType(buffer);
        const result =
            interrogatoryType === "form"
                ? await loadFormInterrogatoryPdfQuestions(buffer)
                : await loadSpecialInterrogatoryPdfQuestions(buffer);

        // Only check duplicates when the PDF provides a non-empty case number.
        const caseNumber = String(result.metadata.caseNumber || "").trim();

        if (caseNumber) {
            const existing = await serverClient.fetch(
                groq`*[_type == "interrogatory" && caseNumber == $caseNumber][0]{_id}`,
                { caseNumber }
            );

            if (existing) {
                return NextResponse.json({ error: "Case already exists" }, { status: 409 });
            }
        }

        const now = new Date().toISOString();
        const payload = {
            client: { _type: "reference", _ref: existingClient._id },
            caseNumber,
            metadata: result.metadata,
            interrogatoryType: interrogatoryType === "form" ? "form" : "special",
            interrogatories: result.interrogatories.map((q) => ({
                _key: crypto.randomUUID(),
                number: q.number,
                question: q.question,
                questionLines: q.questionLines || [],
                plaintiffAttorneyResponse: "",
                plaintiffClientResponse: "",
            })),
            createdAt: now,
            updatedAt: now,
        };

        const interrogatory = await serverClient.create({
            _type: "interrogatory",
            ...payload,
        });

        const baseUrl = process.env.BASE_URL;
        if (!baseUrl) {
            return NextResponse.json({ error: "BASE_URL is not configured" }, { status: 500 });
        }

        const clientUrl = `${baseUrl}/interrogatories/${encodeURIComponent(existingClient.clientPortalCode)}`;
        const secureUrl = `${baseUrl}/portal/${encodeURIComponent(existingClient.clientId || existingClient._id)}/interrogatories?token=${encodeURIComponent(existingClient.clientAccessToken)}`;
        const message = `Hi ${existingClient.clientName}, this is GOC Legal. Please complete your interrogatories through our secure portal: ${clientUrl}`;

        try {
            const sms = await sendSms(existingClient.clientPhone, message);

            await serverClient
                .patch(existingClient._id)
                .set({ lastCommunicationAt: now, lastOutboundMessageAt: now, updatedAt: now })
                .append("communications", [{ _key: crypto.randomUUID(), direction: "outbound", channel: "sms", type: "interrogatories_link", message, status: "sent", providerMessageId: sms.sid, sentAt: now }])
                .commit();
        } catch (smsError) {
            console.error("INTERROGATORY SMS ERROR", smsError);
            return NextResponse.json({ error: "Interrogatories were uploaded, but the client text could not be sent.", interrogatoryId: interrogatory._id }, { status: 502 });;
        }

        return NextResponse.json({
            success: true,
            clientId: existingClient.clientId || existingClient._id,
            caseNumber: payload.caseNumber,
            interrogatoryUrl: secureUrl,
            shortUrl: clientUrl,
            messageSent: true,
            redirectTo: `/portal/${encodeURIComponent(existingClient.clientId || existingClient._id)}/interrogatories`,
        });
    } catch (e: unknown) {
        console.error("ADD INTERROGATORIES ERROR", e);
        return NextResponse.json({ error: e instanceof Error ? e.message : "Unable to add interrogatories" }, { status: 500 });;
    }
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ clientId: string }> }) {
    try {
        const { clientId } = await context.params;
        const decodedClientId = decodeURIComponent(clientId);
        const { type = "intake" } = await req.json().catch(() => ({}));
        if (!["intake", "interrogatories", "google_review"].includes(type)) return NextResponse.json({ error: "Invalid message type" }, { status: 400 });
        const client = await serverClient.fetch(groq`*[_type == "clientType" && (_id == $clientId || clientId == $clientId)][0]{_id,clientId,clientName,clientPhone,clientAccessToken,portalShortCode}`, { clientId: decodedClientId });
        if (!client) return NextResponse.json({ error: "Client not found" }, { status: 404 });
        if (!client.clientPhone) return NextResponse.json({ error: "Client phone number is missing" }, { status: 400 });
        const now = new Date().toISOString();
        if (type === "google_review") {
            const reviewUrl = process.env.GOOGLE_REVIEW_URL;
            if (!reviewUrl) return NextResponse.json({ error: "GOOGLE_REVIEW_URL is not configured" }, { status: 500 });
            const message = `Hi ${client.clientName}, thank you for choosing GOC Legal. We would appreciate it if you could share your experience by leaving us a Google review: ${reviewUrl}`;
            try {
                const sms = await sendSms(client.clientPhone, message);
                await serverClient.patch(client._id).set({ lastCommunicationAt: now, lastOutboundMessageAt: now, updatedAt: now }).append("communications", [{ _key: crypto.randomUUID(), direction: "outbound", channel: "sms", type: "general", message, status: "sent", providerMessageId: sms.sid, sentAt: now }]).commit();
                return NextResponse.json({ success: true, messageSent: true });
            } catch (error) {
                console.error("GOOGLE REVIEW SMS ERROR", error);
                return NextResponse.json({ error: "Unable to send Google review SMS" }, { status: 502 });
            }
        }
        if (!client.clientAccessToken) return NextResponse.json({ error: "Client access token is missing" }, { status: 400 });
        let shortCode = client.portalShortCode;
        if (!shortCode) {
            do {
                shortCode = crypto.randomBytes(6).toString("base64url");
            } while (await serverClient.fetch(`*[_type == "clientType" && portalShortCode == $code][0]._id`, { code: shortCode }));
            await serverClient.patch(client._id).set({ portalShortCode: shortCode }).commit();
        }
        const baseUrl = (process.env.BASE_URL || "https://www.goclegal.com").replace(/\/$/, "");
        const shortUrl = `${baseUrl}/redirect/${shortCode}?type=${type}`;
        const message = type === "interrogatories"
            ? `Hi ${client.clientName}, this is GOC Legal. Please complete your interrogatories using this secure link: ${shortUrl}`
            : `Hi ${client.clientName}, this is GOC Legal. Please complete your client intake using this secure link: ${shortUrl}`;
        try {
            const sms = await sendSms(client.clientPhone, message);
            await serverClient.patch(client._id).set({ lastCommunicationAt: now, lastOutboundMessageAt: now, updatedAt: now }).append("communications", [{ _key: crypto.randomUUID(), direction: "outbound", channel: "sms", type: type === "interrogatories" ? "interrogatories_link" : "intake_link", message, status: "sent", providerMessageId: sms.sid, sentAt: now }]).commit();
            return NextResponse.json({ success: true, messageSent: true });
        } catch (error) {
            console.error("RESEND SMS ERROR", error);
            return NextResponse.json({ error: `Unable to send ${type} link` }, { status: 502 });
        }
    } catch (error) {
        console.error("RESEND LINK ERROR", error);
        return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to send message" }, { status: 500 });
    }
}


