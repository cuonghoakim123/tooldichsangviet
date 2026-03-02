import { z } from "zod";

export const videoJobStatuses = [
  "uploading",
  "extracting_audio",
  "transcribing",
  "translating",
  "generating_voice_vi",
  "generating_voice_en",
  "merging_video_vi",
  "merging_video_en",
  "completed",
  "error",
] as const;

export type VideoJobStatus = (typeof videoJobStatuses)[number];

export const targetLanguages = ["vi", "en"] as const;
export type TargetLanguage = (typeof targetLanguages)[number];

export const subtitleOptions = ["none", "vi", "en"] as const;
export type SubtitleOption = (typeof subtitleOptions)[number];

export interface VideoJob {
  id: string;
  originalFilename: string;
  status: VideoJobStatus;
  progress: number;
  statusMessage: string;
  subtitleLang: SubtitleOption;
  originalTranscript?: string;
  detectedLanguage?: string;
  translationVi?: string;
  translationEn?: string;
  outputVideoVi?: string;
  outputVideoEn?: string;
  outputVideoViSub?: string;
  outputVideoEnSub?: string;
  error?: string;
  createdAt: string;
}

export interface TranslationResult {
  language: TargetLanguage;
  text: string;
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export const createJobSchema = z.object({
  originalFilename: z.string().min(1),
});

export type CreateJob = z.infer<typeof createJobSchema>;

export const users = undefined;
export type InsertUser = { username: string; password: string };
export type User = { id: string; username: string; password: string };
