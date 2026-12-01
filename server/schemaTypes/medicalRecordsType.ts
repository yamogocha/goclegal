
import { defineArrayMember, defineField, defineType } from "sanity";

export const medicalRecordsType = defineType({
    name: "medicalRecordsType",
    title: "Medical Records",
    type: "document",
    fields: [
        defineField({
            name: "client",
            title: "Client",
            type: "reference",
            to: [{ type: "clientType" }],
            validation: (Rule) => Rule.required(),
        }),
        defineField({
            name: "injuries",
            title: "Description of Injuries",
            type: "text",
        }),
        defineField({
            name: "medicalCare",
            title: "Description of Medical Care Received",
            type: "text",
        }),
        defineField({
            name: "medicalProvider",
            title: "Name and Address of Medical Provider",
            type: "text",
        }),
        defineField({
            name: "medicalRecordFiles",
            title: "Medical Records",
            type: "array",
            of: [
                defineArrayMember({
                    type: "file",
                    options: { accept: "image/*,.pdf" },
                }),
            ],
        }),
        defineField({
            name: "mriImages",
            title: "MRI Images",
            type: "array",
            of: [
                defineArrayMember({
                    type: "object",
                    fields: [
                        defineField({
                            name: "title",
                            title: "Folder / Study Name",
                            type: "string",
                        }),
                        defineField({
                            name: "uploadedAt",
                            title: "Uploaded At",
                            type: "datetime",
                        }),
                        defineField({
                            name: "files",
                            title: "DICOM Files",
                            type: "array",
                            of: [
                                defineArrayMember({
                                    type: "file",
                                    options: {
                                        accept: ".dcm,application/dicom,application/octet-stream",
                                    },
                                }),
                            ],
                        }),
                    ],
                }),
            ],
        }),
        defineField({
            name: "medicalRecordShares",
            title: "Medical Record Shares",
            type: "array",
            of: [
                defineArrayMember({
                    type: "object",
                    name: "medicalRecordShare",
                    fields: [
                        defineField({
                            name: "assetId",
                            title: "DICOM Asset ID",
                            type: "string",
                        }),
                        defineField({
                            name: "fileName",
                            title: "File Name",
                            type: "string",
                        }),
                        defineField({
                            name: "tokenHash",
                            title: "Share Token Hash",
                            type: "string",
                            hidden: true,
                        }),
                        defineField({
                            name: "createdAt",
                            title: "Created At",
                            type: "datetime",
                        }),
                        defineField({
                            name: "expiresAt",
                            title: "Expires At",
                            type: "datetime",
                        }),
                        defineField({
                            name: "revokedAt",
                            title: "Revoked At",
                            type: "datetime",
                        }),
                    ],
                }),
            ],
        }),
        defineField({
            name: "createdAt",
            title: "Created At",
            type: "datetime",
            initialValue: () => new Date().toISOString(),
        }),
        defineField({
            name: "updatedAt",
            title: "Updated At",
            type: "datetime",
        }),
    ],
    preview: {
        select: {
            title: "client.clientName",
            subtitle: "client.caseNumber",
        },
    },
});
