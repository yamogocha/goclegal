import { extractImageBase64, Block, toPortatbleTextBlock, slugify, getRecentPosts } from "@/lib/blog";
import { imageRespInput, getOpenAI, postRespInput, postRespInstructions, weeklyPostSchema } from "@/lib/openai";
import { serverClient } from "@/sanity/serverClient";
import { NextResponse } from "next/server";

const openai = getOpenAI();
type GeneratedBlog = {
    title: string;
    headline: string;
    buttonText: string;
    phoneNumber: string;
    columnLeft: Block[];
    columnRight: Block[];
};

export async function generateWeeklyBlog() {
    try {
        const recentTopics = await getRecentPosts(12)
        const recentTopicHints = recentTopics.map(({ title, slug }) => ({ title, slug }))
        const blogResp = await openai.responses.create({
            model: "gpt-5", tools: [{ type: "web_search" }],
            instructions: postRespInstructions(recentTopicHints),
            text: { format: { type: "json_schema", name: "weekly_blog", schema: weeklyPostSchema } },
            input: postRespInput
        });

        const generated: GeneratedBlog = JSON.parse(blogResp.output_text)
        const slug = slugify(generated.title)
        const FIRM_PHONE_NUMBER = "510-846-0928";
        const CTA_TEXT = "Get a free case review, contact GOC Legal today.";
        const imageResp = await openai.responses.create({
            model: "gpt-5",
            tools: [{
                type: "image_generation",
                model: "gpt-image-2.6-sunburst",
                action: "generate",
                quality: "high",
                size: "1536x1024",
                output_format: "jpeg"
            }],
            tool_choice: { type: "image_generation" },
            input: imageRespInput(generated.title)
        });
        const imageBase64 = extractImageBase64(imageResp)
        const imageBuffer = Buffer.from(imageBase64, "base64")
        const uploadedImage = await serverClient.assets.upload("image", imageBuffer, { filename: `${slug}.jpeg`, contentType: "image/jpeg" });

        const doc = {
            _type: "post",
            title: generated.title,
            headline: generated.headline,
            date: new Date().toISOString(),
            slug: { _type: "slug", current: slug },
            image: { _type: "image", asset: { _type: "reference", _ref: uploadedImage._id } },
            columnLeft: generated.columnLeft.flatMap(toPortatbleTextBlock),
            columnRight: generated.columnRight.flatMap(toPortatbleTextBlock),
            buttonText: CTA_TEXT,
            phoneNumber: FIRM_PHONE_NUMBER
        }

        const weeklyBlog = await serverClient.create(doc)
        return NextResponse.json({
            ok: true,
            id: weeklyBlog._id,
            slug,
            title: generated.title
        })

    } catch (err: any) {
        return NextResponse.json(
            { ok: false, error: err.message },
            { status: 500 }
        )
    }
}