import { spawn } from "child_process";
import { writeFile, unlink, readFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import { join } from "path";
import { randomUUID } from "crypto";
import { tmpdir } from "os";
import OpenAI, { toFile } from "openai";
import { storage } from "./storage";
import type { TranscriptSegment, SubtitleOption } from "@shared/schema";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const UPLOAD_DIR = join(process.cwd(), "uploads");
const OUTPUT_DIR = join(process.cwd(), "outputs");

async function ensureDirs() {
  if (!existsSync(UPLOAD_DIR)) await mkdir(UPLOAD_DIR, { recursive: true });
  if (!existsSync(OUTPUT_DIR)) await mkdir(OUTPUT_DIR, { recursive: true });
}

function runFFmpeg(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", args);
    let stderr = "";
    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    proc.on("close", (code) => {
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
    });
    proc.on("error", reject);
  });
}

function runFFprobe(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffprobe", args);
    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    proc.on("close", (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`ffprobe exited with code ${code}: ${stderr}`));
    });
    proc.on("error", reject);
  });
}

async function extractAudio(videoPath: string): Promise<string> {
  const audioPath = join(tmpdir(), `audio-${randomUUID()}.wav`);
  await runFFmpeg([
    "-i", videoPath,
    "-vn",
    "-acodec", "pcm_s16le",
    "-ar", "16000",
    "-ac", "1",
    "-y",
    audioPath,
  ]);
  return audioPath;
}

async function getVideoDuration(videoPath: string): Promise<number> {
  const output = await runFFprobe([
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    videoPath,
  ]);
  return parseFloat(output.trim());
}

async function transcribeAudio(audioPath: string): Promise<string> {
  const audioBuffer = await readFile(audioPath);
  const file = await toFile(audioBuffer, "audio.wav");
  const response = await openai.audio.transcriptions.create({
    file,
    model: "gpt-4o-mini-transcribe",
  });
  return response.text;
}

async function createTimedSegments(
  text: string,
  duration: number
): Promise<TranscriptSegment[]> {
  const response = await openai.chat.completions.create({
    model: "gpt-5.2",
    messages: [
      {
        role: "system",
        content: `You are a subtitle timing assistant. Split the following transcript into subtitle segments for a video that is ${duration.toFixed(1)} seconds long.

Rules:
- Each segment should be 1-2 sentences, suitable for subtitles (max ~80 characters per segment)
- Distribute the segments evenly across the video duration
- Return ONLY a JSON array with objects: [{"start": 0.0, "end": 3.5, "text": "..."}, ...]
- start/end are in seconds, must cover 0 to ${duration.toFixed(1)}
- No overlapping segments
- No extra text, only the JSON array`,
      },
      {
        role: "user",
        content: text,
      },
    ],
    max_completion_tokens: 4096,
  });

  const content = response.choices[0]?.message?.content || "[]";
  try {
    const jsonMatch = content.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [{ start: 0, end: duration, text }];
    const parsed = JSON.parse(jsonMatch[0]);
    return parsed.map((seg: any) => ({
      start: Number(seg.start) || 0,
      end: Number(seg.end) || duration,
      text: String(seg.text || "").trim(),
    }));
  } catch {
    return [{ start: 0, end: duration, text }];
  }
}

async function translateText(
  text: string,
  targetLang: "vi" | "en"
): Promise<string> {
  const langName = targetLang === "vi" ? "Vietnamese" : "English";
  const response = await openai.chat.completions.create({
    model: "gpt-5.2",
    messages: [
      {
        role: "system",
        content: `You are a professional translator. Translate the following text to ${langName}. 
Keep the meaning, tone, and natural flow of the original. 
Only output the translation, nothing else.
If the text is already in ${langName}, still provide a natural, refined version.`,
      },
      {
        role: "user",
        content: text,
      },
    ],
    max_completion_tokens: 4096,
  });
  return response.choices[0]?.message?.content || text;
}

async function translateSegments(
  segments: TranscriptSegment[],
  targetLang: "vi" | "en"
): Promise<TranscriptSegment[]> {
  const langName = targetLang === "vi" ? "Vietnamese" : "English";
  const numberedLines = segments
    .map((seg, i) => `[${i}] ${seg.text}`)
    .join("\n");

  const response = await openai.chat.completions.create({
    model: "gpt-5.2",
    messages: [
      {
        role: "system",
        content: `You are a professional subtitle translator. Translate each numbered line to ${langName}.
Keep the same numbering format [0], [1], [2], etc.
Each line should be a natural translation suitable for subtitles (concise and clear).
Only output the translated lines, nothing else.
If a line is already in ${langName}, provide a natural refined version.`,
      },
      {
        role: "user",
        content: numberedLines,
      },
    ],
    max_completion_tokens: 4096,
  });

  const translatedText = response.choices[0]?.message?.content || "";
  const translatedLines = translatedText.split("\n").filter((l) => l.trim());

  return segments.map((seg, i) => {
    const line = translatedLines.find((l) => l.startsWith(`[${i}]`));
    const translatedContent = line
      ? line.replace(/^\[\d+\]\s*/, "").trim()
      : seg.text;
    return {
      start: seg.start,
      end: seg.end,
      text: translatedContent,
    };
  });
}

function formatTimeSrt(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

function segmentsToSrt(segments: TranscriptSegment[]): string {
  return segments
    .map(
      (seg, i) =>
        `${i + 1}\n${formatTimeSrt(seg.start)} --> ${formatTimeSrt(seg.end)}\n${seg.text}\n`
    )
    .join("\n");
}

async function burnSubtitles(
  videoPath: string,
  srtContent: string,
  outputPath: string
): Promise<void> {
  const srtPath = join(tmpdir(), `subs-${randomUUID()}.srt`);
  await writeFile(srtPath, srtContent, "utf-8");

  try {
    const escapedSrtPath = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:");
    await runFFmpeg([
      "-i", videoPath,
      "-vf", `subtitles=${escapedSrtPath}:force_style='FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Shadow=1,MarginV=30'`,
      "-c:a", "copy",
      "-y",
      outputPath,
    ]);
  } finally {
    await unlink(srtPath).catch(() => {});
  }
}

async function generateSpeech(
  text: string,
  voice: "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer" = "nova"
): Promise<Buffer> {
  const response = await openai.chat.completions.create({
    model: "gpt-audio",
    modalities: ["text", "audio"],
    audio: { voice, format: "wav" },
    messages: [
      {
        role: "system",
        content:
          "You are a professional voice actor performing dubbing for a video. Read the text naturally with appropriate emotion and pacing. Only speak the given text, do not add anything.",
      },
      {
        role: "user",
        content: `Please read this text aloud: ${text}`,
      },
    ],
  });
  const audioData = (response.choices[0]?.message as any)?.audio?.data ?? "";
  return Buffer.from(audioData, "base64");
}

async function mergeAudioWithVideo(
  videoPath: string,
  audioBuffer: Buffer,
  outputPath: string
): Promise<void> {
  const tempAudioPath = join(tmpdir(), `dubbed-audio-${randomUUID()}.wav`);
  await writeFile(tempAudioPath, audioBuffer);

  try {
    const duration = await getVideoDuration(videoPath);

    const adjustedAudioPath = join(tmpdir(), `adjusted-audio-${randomUUID()}.wav`);
    await runFFmpeg([
      "-i", tempAudioPath,
      "-af", `apad,atrim=0:${duration}`,
      "-ar", "24000",
      "-ac", "1",
      "-y",
      adjustedAudioPath,
    ]);

    await runFFmpeg([
      "-i", videoPath,
      "-i", adjustedAudioPath,
      "-c:v", "copy",
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-shortest",
      "-y",
      outputPath,
    ]);

    await unlink(adjustedAudioPath).catch(() => {});
  } finally {
    await unlink(tempAudioPath).catch(() => {});
  }
}

async function mergeAudioSubtitlesWithVideo(
  videoPath: string,
  audioBuffer: Buffer,
  srtContent: string,
  outputPath: string
): Promise<void> {
  const tempAudioPath = join(tmpdir(), `dubbed-audio-${randomUUID()}.wav`);
  const srtPath = join(tmpdir(), `subs-${randomUUID()}.srt`);
  await writeFile(tempAudioPath, audioBuffer);
  await writeFile(srtPath, srtContent, "utf-8");

  try {
    const duration = await getVideoDuration(videoPath);

    const adjustedAudioPath = join(tmpdir(), `adjusted-audio-${randomUUID()}.wav`);
    await runFFmpeg([
      "-i", tempAudioPath,
      "-af", `apad,atrim=0:${duration}`,
      "-ar", "24000",
      "-ac", "1",
      "-y",
      adjustedAudioPath,
    ]);

    const escapedSrtPath = srtPath.replace(/\\/g, "/").replace(/:/g, "\\:");
    await runFFmpeg([
      "-i", videoPath,
      "-i", adjustedAudioPath,
      "-vf", `subtitles=${escapedSrtPath}:force_style='FontSize=22,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=2,Shadow=1,MarginV=30'`,
      "-map", "0:v:0",
      "-map", "1:a:0",
      "-c:a", "aac",
      "-shortest",
      "-y",
      outputPath,
    ]);

    await unlink(adjustedAudioPath).catch(() => {});
  } finally {
    await unlink(tempAudioPath).catch(() => {});
    await unlink(srtPath).catch(() => {});
  }
}

export async function processVideo(
  jobId: string,
  videoPath: string,
  subtitleLang: SubtitleOption = "none"
) {
  await ensureDirs();

  try {
    storage.updateJob(jobId, {
      status: "extracting_audio",
      progress: 8,
      statusMessage: "Extracting audio from video...",
    });

    const audioPath = await extractAudio(videoPath);

    storage.updateJob(jobId, {
      status: "transcribing",
      progress: 18,
      statusMessage: "Transcribing audio with AI...",
    });

    const transcript = await transcribeAudio(audioPath);
    await unlink(audioPath).catch(() => {});

    const duration = await getVideoDuration(videoPath);
    const segments = await createTimedSegments(transcript, duration);

    storage.updateJob(jobId, {
      originalTranscript: transcript,
      status: "translating",
      progress: 32,
      statusMessage: "Translating to Vietnamese and English...",
    });

    const [translationVi, translationEn, segmentsVi, segmentsEn] =
      await Promise.all([
        translateText(transcript, "vi"),
        translateText(transcript, "en"),
        translateSegments(segments, "vi"),
        translateSegments(segments, "en"),
      ]);

    const srtVi = segmentsToSrt(segmentsVi);
    const srtEn = segmentsToSrt(segmentsEn);

    storage.updateJob(jobId, {
      translationVi,
      translationEn,
      status: "generating_voice_vi",
      progress: 45,
      statusMessage: "Generating Vietnamese voice...",
    });

    const viAudio = await generateSpeech(translationVi, "nova");

    storage.updateJob(jobId, {
      status: "generating_voice_en",
      progress: 58,
      statusMessage: "Generating English voice...",
    });

    const enAudio = await generateSpeech(translationEn, "alloy");

    storage.updateJob(jobId, {
      status: "merging_video_vi",
      progress: 72,
      statusMessage: "Merging Vietnamese audio + subtitles with video...",
    });

    const outputViPath = join(OUTPUT_DIR, `${jobId}-vi.mp4`);
    await mergeAudioSubtitlesWithVideo(videoPath, viAudio, srtVi, outputViPath);

    storage.updateJob(jobId, {
      status: "merging_video_en",
      progress: 88,
      statusMessage: "Merging English audio + subtitles with video...",
    });

    const outputEnPath = join(OUTPUT_DIR, `${jobId}-en.mp4`);
    await mergeAudioSubtitlesWithVideo(videoPath, enAudio, srtEn, outputEnPath);

    storage.updateJob(jobId, {
      status: "completed",
      progress: 100,
      statusMessage: "Processing complete!",
      outputVideoVi: `/api/videos/download/${jobId}-vi`,
      outputVideoEn: `/api/videos/download/${jobId}-en`,
    });

    await unlink(videoPath).catch(() => {});
  } catch (error: any) {
    console.error("Video processing error:", error);
    storage.updateJob(jobId, {
      status: "error",
      progress: 0,
      statusMessage: "Processing failed",
      error: error.message || "Unknown error occurred",
    });
  }
}

export { UPLOAD_DIR, OUTPUT_DIR };
