import path from "path";
import fs from "fs";
import { z } from "zod";
import { aiRun, flushPostHog, getOpenAI, weeklyAdCaptionPrompt, weeklyVideoPrompt } from "./openai";
import { toFile } from "openai";
import { getGoogleAccessToken } from "./auth";
import { client } from "@/sanity/client";
import { getErrorMessage, notifySlackError, notifySlackResult } from "./error";
import { serverClient } from "@/sanity/serverClient";

export const runtime = "nodejs";
type WeeklyAdRecord = { _id: string; title: string; status: string; heygenVideoId?: string; };

async function markWeeklyAdFailed(adId: string | undefined, error: unknown) { if (!adId) return; await serverClient.patch(adId).set({ status: "failed", error: getErrorMessage(error) }).commit(); }

const openai = getOpenAI();

const ScriptSchema = z.object({ title: z.string().min(5), script: z.string().max(840) });
type Script = z.infer<typeof ScriptSchema>;

const CreativeSchema = z.object({
  caption: z.string().min(5).max(140),
  hashtags: z.array(z.string().min(2).max(40)).min(5).max(25),
});
type Creative = z.infer<typeof CreativeSchema>;

function getWeekOfMonth(date: Date = new Date()): 1 | 2 | 3 | 4 {
  const week = Math.ceil(date.getDate() / 7);
  return Math.min(week, 4) as 1 | 2 | 3 | 4;
}

async function generateScript(params: { title: string; headline: string }, ai: ReturnType<typeof aiRun>): Promise<Script> {
  try {
    const prompt = weeklyVideoPrompt(params);

    const resp = await openai.responses.create({ model: "gpt-5", input: prompt, ...ai });
    await flushPostHog();
    const text = resp.output_text?.trim();
    if (!text) {
      throw new Error("OpenAI returned empty video script response.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      await notifySlackError("Weekly video script JSON Parse Failed", err, { responseText: text, blogTitle: params.title });
      throw new Error("Video script JSON parsing failed.");
    }

    return ScriptSchema.parse(parsed);
  } catch (err) {
    await notifySlackError("Weekly Ad Caption Generation Failed", err, { blogTitle: params.title });
    throw err;
  }
}

async function generateCaption(params: { title: string; headline: string }, ai: ReturnType<typeof aiRun>): Promise<Creative> {
  try {
    const prompt = weeklyAdCaptionPrompt(params);

    const resp = await openai.responses.create({ model: "gpt-5", input: prompt, ...ai });
    await flushPostHog();
    const text = resp.output_text?.trim();
    if (!text) {
      throw new Error("OpenAI returned empty caption response.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      await notifySlackError("Weekly Ad Caption JSON Parse Failed", err, { responseText: text, blogTitle: params.title });
      throw new Error("Caption JSON parsing failed.");
    }

    return CreativeSchema.parse(parsed);
  } catch (err) {
    await notifySlackError("Weekly Ad Caption Generation Failed", err, { blogTitle: params.title });
    throw err;
  }
}

async function generateImage({ caption, template = "instagram", weekNumber }: { caption: string; template?: "instagram" | "youtube"; weekNumber?: 1 | 2 | 3 | 4 }) {
  try {
    const week = weekNumber ?? getWeekOfMonth();
    const templateName = template === "instagram" ? `instagram-ad-${week}.png` : `youtube-short-${week}.png`;
    const templatePath = path.join(process.cwd(), "public", templateName);
    const isYoutube = template === "youtube";
    const images = await Promise.all([toFile(fs.createReadStream(templatePath), null, { type: "image/png" })]);

    const imgPrompt = `
    Edit the PROVIDED ${isYoutube ? "YouTube Shorts vertical (9:16)" : "Instagram square"} ad template image.

    NON-NEGOTIABLE (must be pixel-faithful):
    - Keep the background exactly the same.
    - Keep the large ALL-CAPS headline exactly the same
    - Keep ALL existing small text exactly the same.
    - Keep the CTA button exactly the same.
    - Keep the white logo EXACTLY the same.
    - Keep layout identical.

    Replace ONLY the quoted body message with:
    "${caption}"

    Change ONLY the attorney clothing.
    Face/head must remain identical.

    Output: clean ${isYoutube ? "9:16 vertical" : "1:1"} image.
    `;

    const size: "1024x1024" | "1024x1536" = isYoutube ? "1024x1536" : "1024x1024";
    const img = await openai.images.edit({
      model: "gpt-image-2.6-sunburst",
      image: images,
      prompt: imgPrompt,
      size,
      quality: "high",
    });
    const b64 = img.data?.[0]?.b64_json;
    if (!b64) {
      throw new Error("OpenAI image generation returned no image data.");
    }
    return Buffer.from(b64, "base64");
  } catch (err) {
    await notifySlackError("Weekly Ad Image Generation Failed", err, { template });
    throw err;
  }
}

async function createHeyGenVideo({
  script,
  date,
  adId,
}: {
  script: string;
  date: string
  adId: string;
}) {
  const res = await fetch("https://api.heygen.com/v3/videos", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Api-Key": process.env.HEYGEN_API_KEY! },
    body: JSON.stringify({
      type: "avatar", avatar_id: process.env.HEYGEN_AVATAR_ID!, voice_id: process.env.HEYGEN_VOICE_ID!,
      script, title: `${date} ${adId}`, resolution: "1080p", aspect_ratio: "9:16", fit: "cover", output_format: "mp4",
      engine: { type: "heygen-avatar-6" }, voice_settings: { speed: 1 },
      callback_url: `${process.env.BASE_URL}/api/webhooks/heygen`, callback_id: adId,
    })
  });

  if (!res.ok) throw new Error(await res.text());
  const json = await res.json();
  const videoId = json?.data?.video_id;
  if (!videoId) {
    throw new Error(`HeyGen did not return a video_id: ${JSON.stringify(json)}`);;
  }

  return videoId;
}

function buildInstagramCaption(message: string, hashtags: string[]) {
  const tags = hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
  return `${message}\n\n${tags}`.trim();
}

async function publishInstagramAndFacebook(opts: { igUserId: string; fbPageId: string; userAccessToken: string; pageAccessToken: string; imageUrl: string; caption: string }) {
  // INSTAGRAM
  const igCreateUrl = `https://graph.facebook.com/v20.0/${opts.igUserId}/media`;
  const igForm = new URLSearchParams();
  igForm.set("image_url", opts.imageUrl);
  igForm.set("caption", opts.caption);
  igForm.set("access_token", opts.userAccessToken);

  const igCreateRes = await fetch(igCreateUrl, { method: "POST", body: igForm });
  const igCreateData = await igCreateRes.json();

  if (!igCreateRes.ok) {
    throw new Error(`IG container creation failed: ${JSON.stringify(igCreateData, null, 2)}`);
  }
  const creationId = igCreateData.id;

  // Wait for IG processing
  const timeoutMs = 10 * 60_000;
  const started = Date.now();
  while (true) {
    const statusUrl = `https://graph.facebook.com/v20.0/${creationId}` + `?fields=status_code,status` + `&access_token=${opts.userAccessToken}`;
    const statusRes = await fetch(statusUrl);
    const statusData = await statusRes.json();
    if (!statusRes.ok) {
      throw new Error(`IG container status failed: ${JSON.stringify(statusData, null, 2)}`);
    }
    const status = statusData.status_code;
    if (status === "FINISHED") { break }
    if (status === "ERROR") {
      throw new Error(`IG processing failed: ${JSON.stringify(statusData, null, 2)}`);
    }
    if (Date.now() - started > timeoutMs) {
      throw new Error(`IG processing timed out. Last status: ${status}`);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }

  // Publish IG media
  const igPublishUrl = `https://graph.facebook.com/v20.0/${opts.igUserId}/media_publish`;
  const igPublishForm = new URLSearchParams();
  igPublishForm.set("creation_id", creationId);
  igPublishForm.set("access_token", opts.userAccessToken);
  const igPublishRes = await fetch(igPublishUrl, { method: "POST", body: igPublishForm });
  const igPublishData = await igPublishRes.json();
  if (!igPublishRes.ok) {
    throw new Error(`IG publish failed: ${JSON.stringify(igPublishData, null, 2)}`);
  }

  // FACEBOOK PAGE POST
  const fbPostUrl = `https://graph.facebook.com/v20.0/${opts.fbPageId}/photos`;
  const fbForm = new URLSearchParams();
  fbForm.set("url", opts.imageUrl);
  fbForm.set("caption", opts.caption);
  fbForm.set("published", "true");
  fbForm.set("access_token", opts.pageAccessToken);
  const fbRes = await fetch(fbPostUrl, { method: "POST", body: fbForm });
  const fbData = await fbRes.json();
  if (!fbRes.ok) {
    throw new Error(`Facebook publish failed: ${JSON.stringify(fbData, null, 2)}`);
  }
  return { instagramPostId: igPublishData.id, facebookPostId: fbData.post_id ?? fbData.id };
}

async function publishInstagramReel(opts: {
  igUserId: string;
  userAccessToken: string;
  reelUrl: string;
  caption: string;
}) {
  // Create Reel container
  const createForm = new URLSearchParams();
  createForm.set("media_type", "REELS");
  createForm.set("video_url", opts.reelUrl);
  createForm.set("caption", opts.caption);
  createForm.set("access_token", opts.userAccessToken);

  const createRes = await fetch(`https://graph.facebook.com/v20.0/${opts.igUserId}/media`, { method: "POST", body: createForm });
  const createData = await createRes.json();
  if (!createRes.ok) {
    throw new Error(`IG Reel creation failed: ${JSON.stringify(createData, null, 2)}`);
  }
  const creationId = createData.id;

  // Wait for processing
  const timeout = Date.now() + 10 * 60_000;
  while (true) {
    const statusRes = await fetch(`https://graph.facebook.com/v20.0/${creationId}?fields=status_code&access_token=${opts.userAccessToken}`);
    const status = await statusRes.json();
    if (!statusRes.ok) {
      throw new Error(JSON.stringify(status));
    }

    if (status.status_code === "FINISHED") {
      // Instagram sometimes reports FINISHED slightly before
      // the media is actually publishable.
      await new Promise(r => setTimeout(r, 5000));
      break
    }
    if (status.status_code === "ERROR") {
      throw new Error(JSON.stringify(status));
    }
    if (Date.now() > timeout) {
      throw new Error("Instagram Reel processing timed out.");
    }
    await new Promise(r => setTimeout(r, 3000));
  }

  // Publish
  const publishForm = new URLSearchParams();
  publishForm.set("creation_id", creationId);
  publishForm.set("access_token", opts.userAccessToken);
  for (let i = 0; i < 5; i++) {
    const publishRes = await fetch(`https://graph.facebook.com/v20.0/${opts.igUserId}/media_publish`, { method: "POST", body: publishForm });
    const publishData = await publishRes.json();
    if (publishRes.ok) { return publishData.id }
    if (JSON.stringify(publishData).includes("Media ID is not available")) {
      await new Promise(r => setTimeout(r, 10000));
      continue
    }
    throw new Error(`IG Reel publish failed: ${JSON.stringify(publishData, null, 2)}`);
  }
}

async function publishFacebookReel(opts: {
  fbPageId: string;
  pageAccessToken: string;
  reelUrl: string;
  caption: string;
}) {
  const form = new URLSearchParams();
  form.set("file_url", opts.reelUrl);
  form.set("description", opts.caption);
  form.set("published", "true");
  form.set("access_token", opts.pageAccessToken);

  const res = await fetch(`https://graph.facebook.com/v20.0/${opts.fbPageId}/videos`, { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Facebook Reel upload failed: ${JSON.stringify(data, null, 2)}`);
  }
  return data.id;
}

async function uploadYoutubeVideo({ videoBuffer, title, description }: { videoBuffer: Buffer; title: string; description: string }) {
  const accessToken = await getGoogleAccessToken();
  const initRes = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(videoBuffer.byteLength),
    },
    body: JSON.stringify({
      snippet: {
        title,
        description,
        categoryId: "22",
      },
      status: {
        privacyStatus: "public",
        selfDeclaredMadeForKids: false,
      },
    }),
  });

  if (!initRes.ok) {
    const err = await initRes.json();
    throw new Error(`YouTube upload init failed: ${JSON.stringify(err, null, 2)}`);
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("YouTube upload URL missing from resumable session.");
  }

  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(videoBuffer.byteLength),
    },
    body: new Uint8Array(videoBuffer),
  });

  const uploadData = await uploadRes.json();
  if (!uploadRes.ok) {
    throw new Error(`YouTube upload failed: ${JSON.stringify(uploadData, null, 2)}`);
  }

  return uploadData.id as string;
}

// Publish B-roll directly to TikTok using the Content Posting API.
async function publishTikTokVideo({ videoBuffer, caption }: { videoBuffer: Buffer; caption: string }): Promise<string> {
  const token = process.env.TIKTOK_ACCESS_TOKEN;
  if (!token) throw new Error("TIKTOK_ACCESS_TOKEN is not configured.");
  const api = "https://open.tiktokapis.com/v2";
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" };
  const creatorRes = await fetch(`${api}/post/publish/creator_info/query/`, { method: "POST", headers });
  const creator = await creatorRes.json();
  if (!creatorRes.ok || creator.error?.code !== "ok") throw new Error(`TikTok creator query failed: ${JSON.stringify(creator)}`);
  const privacy = process.env.TIKTOK_PRIVACY_LEVEL || "PUBLIC_TO_EVERYONE";
  if (!creator.data?.privacy_level_options?.includes(privacy)) throw new Error(`TikTok privacy level ${privacy} is unavailable.`);
  const chunkSize = Math.min(videoBuffer.length, 10 * 1024 * 1024);
  const initRes = await fetch(`${api}/post/publish/video/init/`, {
    method: "POST", headers,
    body: JSON.stringify({
      post_info: { title: caption.slice(0, 2200), privacy_level: privacy, brand_organic_toggle: true, is_aigc: true },
      source_info: { source: "FILE_UPLOAD", video_size: videoBuffer.length, chunk_size: chunkSize, total_chunk_count: Math.ceil(videoBuffer.length / chunkSize) }
    })
  });
  const init = await initRes.json();
  if (!initRes.ok || init.error?.code !== "ok" || !init.data?.publish_id || !init.data?.upload_url) throw new Error(`TikTok upload initialization failed: ${JSON.stringify(init)}`);
  for (let start = 0; start < videoBuffer.length; start += chunkSize) {
    const end = Math.min(start + chunkSize, videoBuffer.length);
    const upload = await fetch(init.data.upload_url, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4", "Content-Length": String(end - start), "Content-Range": `bytes ${start}-${end - 1}/${videoBuffer.length}` },
      body: new Uint8Array(videoBuffer.subarray(start, end))
    });
    if (!upload.ok) throw new Error(`TikTok video upload failed: ${upload.status} ${await upload.text()}`);
  }
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 5000));
    const statusRes = await fetch(`${api}/post/publish/status/fetch/`, { method: "POST", headers, body: JSON.stringify({ publish_id: init.data.publish_id }) });
    const status = await statusRes.json();
    if (!statusRes.ok || status.error?.code !== "ok") throw new Error(`TikTok status check failed: ${JSON.stringify(status)}`);
    if (status.data?.status === "PUBLISH_COMPLETE") return init.data.publish_id;
    if (["FAILED", "SEND_TO_USER_INBOX"].includes(status.data?.status)) throw new Error(`TikTok publishing failed: ${JSON.stringify(status.data)}`);
  }
  throw new Error(`TikTok publishing timed out; publish ID: ${init.data.publish_id}`);
}

async function uploadGBPMedia({ accountId, locationId, imageUrl }: { accountId: string; locationId: string; imageUrl: string }) {
  const accessToken = await getGoogleAccessToken();
  const url = `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/media`;
  const payload = { mediaFormat: "PHOTO", locationAssociation: { category: "ADDITIONAL" }, sourceUrl: imageUrl };
  const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const raw = await res.text();
  let data: any = null;
  let isJson = false;
  try { data = JSON.parse(raw); isJson = true } catch { }

  if (!res.ok) {
    throw new Error(JSON.stringify({ message: "GBP upload failed", status: res.status, statusText: res.statusText, response: isJson ? data : raw.slice(0, 1000) }, null, 2));
  }
  if (!isJson) {
    throw new Error(`GBP upload returned non-JSON response: ${raw.slice(0, 1000)}`);
  }
  if (!data?.name) {
    throw new Error(`GBP response missing media name: ${JSON.stringify(data, null, 2)}`);
  }
  return data.name as string;
}

async function getHeyGenVideo(videoId: string) {
  const res = await fetch(`https://api.heygen.com/v3/videos/${videoId}`, { headers: { "X-Api-Key": process.env.HEYGEN_API_KEY! } });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// Temporary Sanity image asset; delete after all publishing completes.
async function saveStaticAdToSanity(imageBuffer: Buffer, filename: string) {
  try {
    const asset = await serverClient.assets.upload("image", imageBuffer, { filename, contentType: "image/png" });
    return { assetId: asset._id, url: asset.url };
  } catch (err) {
    await notifySlackError("Weekly Ad Sanity Image Upload Failed", err, { filename });
    throw err;
  }
}

async function deleteSanityAsset(assetId?: string) {
  if (!assetId) return;
  try {
    await serverClient.delete(assetId);
    console.log(`[SANITY] Deleted temporary asset ${assetId}`);
  } catch (err) {
    console.error(`[SANITY] Unable to delete temporary asset ${assetId}:`, err);
  }
}

export async function processWeeklyBrollVideo({ weeklyAdId, heygenVideoId, heygenVideoUrl }: { weeklyAdId: string; heygenVideoId: string; heygenVideoUrl: string }) {
  const started = Date.now();
  let tempAvatarPath: string | undefined;
  let temporaryVideoAssetId: string | undefined;
  let completed = false;

  try {
    // Load the existing weekly ad record.
    const ad = await client.getDocument(weeklyAdId);
    if (!ad) throw new Error(`Weekly ad not found for ${weeklyAdId}`);
    if (ad.status === "completed") return { ok: true, duplicate: true, weeklyAdId, heygenVideoId, instagramPostId: ad.instagramPostId, facebookPostId: ad.facebookPostId, instagramReelId: ad.instagramReelId, facebookReelId: ad.facebookReelId, youtubeVideoId: ad.youtubeVideoId, gbpMediaName: ad.gbpMediaName };

    // Static Instagram/Facebook posts are created by generateWeeklyAd().
    const instagramPostId = ad.instagramPostId;
    const facebookPostId = ad.facebookPostId;

    // Mark the existing record as publishing.
    await serverClient.patch(ad._id).set({ status: "publishing", heygenVideoId, error: null }).commit();

    // Download HeyGen video.
    const download = await fetch(heygenVideoUrl);
    if (!download.ok) throw new Error(`Unable to download HeyGen video: ${download.status} ${download.statusText}`);
    const buffer = Buffer.from(await download.arrayBuffer());
    const tempDir = path.join("/tmp", "weekly-ad");
    await fs.promises.mkdir(tempDir, { recursive: true });
    tempAvatarPath = path.join(tempDir, `${weeklyAdId}-heygen.mp4`);
    await fs.promises.writeFile(tempAvatarPath, buffer);

    // Build storyboard, alignment, timeline, and B-roll.
    const { generateStoryboard, alignStoryboardToAvatar, storyboardToAlignedTimeline, renderBrollVideo, getVideoDuration } = await import("@/lib/videoAd");
    const avatarDuration = await getVideoDuration(tempAvatarPath);
    const storyboard = await generateStoryboard(ad.script, avatarDuration);
    const alignedStoryboard = await alignStoryboardToAvatar(storyboard, tempAvatarPath);
    const timeline = await storyboardToAlignedTimeline(alignedStoryboard);
    const rendered = await renderBrollVideo(timeline, tempAvatarPath, false);
    temporaryVideoAssetId = rendered.assetId;
    const reelUrl = rendered.url;

    // Download rendered B-roll video for YouTube.
    const renderedDownload = await fetch(reelUrl);
    if (!renderedDownload.ok) throw new Error(`Unable to download rendered B-roll video: ${renderedDownload.status} ${renderedDownload.statusText}`);
    const renderedBuffer = Buffer.from(await renderedDownload.arrayBuffer());
    const caption = buildInstagramCaption(ad.caption, ad.hashtags);

    // Instagram Reel.
    let instagramReelId = ad.instagramReelId;
    if (!instagramReelId) {
      for (let i = 0; i < 5; i++) {
        try {
          instagramReelId = await publishInstagramReel({ igUserId: process.env.IG_USER_ID!, userAccessToken: process.env.FB_USER_ACCESS_TOKEN!, reelUrl, caption });
          break;
        } catch (err) {
          if (!String(err).includes("Media ID is not available")) throw err;
          await new Promise<void>(resolve => setTimeout(resolve, 10000));
        }
      }
      if (!instagramReelId) throw new Error("Instagram Reel never became ready.");
      await serverClient.patch(ad._id).set({ instagramReelId }).commit();
    }

    // Facebook Reel.
    let facebookReelId = ad.facebookReelId;
    if (!facebookReelId) {
      facebookReelId = await publishFacebookReel({ fbPageId: process.env.FB_PAGE_ID!, pageAccessToken: process.env.FB_PAGE_ACCESS_TOKEN!, reelUrl, caption });
      await serverClient.patch(ad._id).set({ facebookReelId }).commit();
    }

    // YouTube Short.
    let youtubeVideoId = ad.youtubeVideoId;
    if (!youtubeVideoId) {
      youtubeVideoId = await uploadYoutubeVideo({ videoBuffer: renderedBuffer, title: ad.title, description: `${ad.caption}\n\n${ad.hashtags.join(" ")}` });
      await serverClient.patch(ad._id).set({ youtubeVideoId }).commit();
    }

    // Publish TikTok video.
    let tikTokPublishId = ad.tikTokPublishId;
    if (!tikTokPublishId) {
      tikTokPublishId = await publishTikTokVideo({ videoBuffer: renderedBuffer, caption: buildInstagramCaption(ad.caption, ad.hashtags) });
      await serverClient.patch(ad._id).set({ tikTokPublishId }).commit();
    }

    // Google Business Profile.
    let gbpMediaName = ad.gbpMediaName;
    if (!gbpMediaName) {
      gbpMediaName = await uploadGBPMedia({ accountId: process.env.GBP_ACCOUNT_ID!, locationId: process.env.GBP_LOCATION_ID!, imageUrl: ad.imageUrl });
      await serverClient.patch(ad._id).set({ gbpMediaName }).commit();
    }

    // Complete only after every B-roll publication succeeds.
    await serverClient.patch(ad._id).set({ status: "completed", completedAt: new Date().toISOString(), error: null }).commit();
    completed = true;

    // Delete only the temporary rendered B-roll asset and local HeyGen file.
    if (temporaryVideoAssetId) await deleteSanityAsset(temporaryVideoAssetId);
    if (tempAvatarPath) await fs.promises.unlink(tempAvatarPath).catch(() => { });

    // Static post IDs are preserved from generateWeeklyAd().
    await notifySlackResult("Weekly Ad Completed", { weeklyAdId, videoUrl: reelUrl, heygenVideoId, instagramPostId, facebookPostId, instagramReelId, facebookReelId, youtubeVideoId, tikTokPublishId, gbpMediaName, durationMs: Date.now() - started }).catch(err => console.error("[SLACK] Completion notification failed:", err));
    return { ok: true, weeklyAdId, videoUrl: reelUrl, heygenVideoId, instagramPostId, facebookPostId, instagramReelId, facebookReelId, youtubeVideoId, tikTokPublishId, gbpMediaName };
  } catch (err) {
    if (tempAvatarPath) await fs.promises.unlink(tempAvatarPath).catch(() => { });

    if (!completed) {
      if (temporaryVideoAssetId) await deleteSanityAsset(temporaryVideoAssetId);
      const currentAd = await client.getDocument(weeklyAdId).catch(() => null);
      if (currentAd?._id) await serverClient.patch(currentAd._id).set({ status: "pending", error: getErrorMessage(err) }).commit().catch(cleanupErr => console.error("[SANITY] Failed resetting weeklyAd:", cleanupErr));
    }

    await notifySlackError("Weekly Ad Processing Failure", err, { weeklyAdId, heygenVideoId });
    throw err;
  }
}

export async function generateWeeklyAd({ dryRun = false }: { dryRun?: boolean } = {}) {
  const start = Date.now();
  const result: any = { ok: true, dryRun, durationMs: 0 };
  let weeklyAdId: string | undefined;
  try {
    const post = await client.fetch<{ title: string; headline: string; slug: string; date: string }>(`*[_type=="post" && defined(date)] | order(date desc)[0]{title,headline,"slug":slug.current,date}`);
    if (!post) throw new Error("No blog post found.");
    const { title, headline, slug, date } = post;

    // Existing records only resume B-roll/video processing.
    const existing = await serverClient.fetch<WeeklyAdRecord | null>(`*[_type=="weeklyAd" && title==$title][0]{_id,title,status,heygenVideoId}`, { title });
    if (existing) {
      weeklyAdId = existing._id;
      if (existing.status === "completed") return { ...result, skipped: true, reason: "completed", weeklyAdId: existing._id, heygenVideoId: existing.heygenVideoId, durationMs: Date.now() - start };

      const existingHeyGenVideoId = existing.heygenVideoId;

      // Existing HeyGen video: do not process B-roll here.
      // The HeyGen webhook → GitHub Actions path owns B-roll processing.
      if (existingHeyGenVideoId) {
        console.log(`[WEEKLY AD] HeyGen video already exists for "${title}": ${existingHeyGenVideoId}`);
        console.log("[WEEKLY AD] B-roll processing is owned by the HeyGen webhook.");
        Object.assign(result, {
          weeklyAdId: existing._id,
          heygenVideoId: existingHeyGenVideoId,
          waitingForHeyGenWebhook: true,
        });
        result.durationMs = Date.now() - start;
        return result;
      }

      // Existing record without HeyGen: create HeyGen; its webhook will process B-roll.
      console.log(`[WEEKLY AD] Existing ad has no HeyGen video yet: ${existing._id}`);
      const existingAd = await serverClient.fetch<{ _id: string; script: string } | null>(`*[_type=="weeklyAd" && _id==$id][0]{_id,script}`, { id: existing._id });
      if (!existingAd) throw new Error(`Weekly ad not found: ${existing._id}`);
      const heygenVideoId = await createHeyGenVideo({ script: existingAd.script, date, adId: existing._id });
      await serverClient.patch(existing._id).set({ heygenVideoId, status: "pending" }).commit();
      Object.assign(result, { heygenVideoId, weeklyAdId: existing._id });

      if (dryRun) {
        for (let i = 0; i < 60; i++) {
          await new Promise(r => setTimeout(r, 5000));
          const status = await getHeyGenVideo(heygenVideoId);
          if (status.data.status === "completed") { result.videoUrl = status.data.video_url; result.durationMs = Date.now() - start; return result; }
          if (status.data.status === "failed") throw new Error(status.data.failure_reason);
        }
        throw new Error("HeyGen timed out.");
      }

      result.durationMs = Date.now() - start;
      await notifySlackResult("Weekly Ad Result", result);
      return result;
    }

    // New weekly ad: generate script, caption, static image, and publish static posts immediately.
    const ai = aiRun("weekly-ad");
    const { script } = await generateScript({ title, headline }, ai);
    const { caption, hashtags } = await generateCaption({ title, headline }, ai);
    const imageBuffer = await generateImage({ caption, weekNumber: getWeekOfMonth() });
    const imageAsset = await saveStaticAdToSanity(imageBuffer, `${slug}.png`);

    // Create the record before external publishing so the image remains tracked.
    const weeklyAd = await serverClient.create({
      _type: "weeklyAd",
      status: "pending",
      title,
      slug,
      script,
      caption,
      hashtags,
      imageUrl: imageAsset.url,
      imageAssetId: imageAsset.assetId,
    });
    weeklyAdId = weeklyAd._id;

    // Publish static Instagram + Facebook immediately.
    const staticAds = await publishInstagramAndFacebook({
      igUserId: process.env.IG_USER_ID!,
      fbPageId: process.env.FB_PAGE_ID!,
      userAccessToken: process.env.FB_USER_ACCESS_TOKEN!,
      pageAccessToken: process.env.FB_PAGE_ACCESS_TOKEN!,
      imageUrl: imageAsset.url,
      caption: buildInstagramCaption(caption, hashtags),
    });
    await serverClient.patch(weeklyAdId).set({ instagramPostId: staticAds.instagramPostId, facebookPostId: staticAds.facebookPostId }).commit();

    // Generate HeyGen exactly once; webhook handles B-roll/video publishing for new videos.
    const heygenVideoId = await createHeyGenVideo({ script, date, adId: weeklyAdId });
    await serverClient.patch(weeklyAdId).set({ heygenVideoId }).commit();
    Object.assign(result, { weeklyAdId, heygenVideoId, imageUrl: imageAsset.url, instagramPostId: staticAds.instagramPostId, facebookPostId: staticAds.facebookPostId });

    if (dryRun) {
      for (let i = 0; i < 60; i++) {
        await new Promise(r => setTimeout(r, 5000));
        const status = await getHeyGenVideo(heygenVideoId);
        if (status.data.status === "completed") { result.videoUrl = status.data.video_url; result.durationMs = Date.now() - start; return result; }
        if (status.data.status === "failed") throw new Error(status.data.failure_reason);
      }
      throw new Error("HeyGen timed out.");
    }

    result.durationMs = Date.now() - start;
    await notifySlackResult("Weekly Ad Result", result);
    return result;
  } catch (err) {
    await markWeeklyAdFailed(weeklyAdId, err);
    await notifySlackError("Weekly Ad Fatal Pipeline Failure", err, { dryRun, weeklyAdId });
    return { ok: false, error: getErrorMessage(err), weeklyAdId, durationMs: Date.now() - start };
  }
}

// TEMP: One-time repair for a deleted static weekly-ad image.
export async function repairWeeklyAdStaticImage(weeklyAdId: string) { const ad = await serverClient.fetch<{ _id: string; title: string; caption: string; hashtags: string[]; slug: string } | null>(`*[_type=="weeklyAd" && _id==$id][0]{_id,title,caption,hashtags,slug}`, { id: weeklyAdId }); if (!ad) throw new Error(`Weekly ad not found: ${weeklyAdId}`); console.log(`[REPAIR] Regenerating static ad image for ${ad._id}`); const imageBuffer = await generateImage({ caption: ad.caption, weekNumber: getWeekOfMonth() }); const imageAsset = await saveStaticAdToSanity(imageBuffer, `${ad.slug}.png`); const caption = buildInstagramCaption(ad.caption, ad.hashtags); console.log(`[REPAIR] New Sanity image: ${imageAsset.url}`); const staticAds = await publishInstagramAndFacebook({ igUserId: process.env.IG_USER_ID!, fbPageId: process.env.FB_PAGE_ID!, userAccessToken: process.env.FB_USER_ACCESS_TOKEN!, pageAccessToken: process.env.FB_PAGE_ACCESS_TOKEN!, imageUrl: imageAsset.url, caption, }); await serverClient.patch(ad._id).set({ imageUrl: imageAsset.url, imageAssetId: imageAsset.assetId, instagramPostId: staticAds.instagramPostId, facebookPostId: staticAds.facebookPostId, error: null, }).commit(); console.log(`[REPAIR] Static ad repaired successfully.`); return { ok: true, weeklyAdId: ad._id, imageUrl: imageAsset.url, imageAssetId: imageAsset.assetId, instagramPostId: staticAds.instagramPostId, facebookPostId: staticAds.facebookPostId, }; }

