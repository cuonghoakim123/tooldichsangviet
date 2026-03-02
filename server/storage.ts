import { type VideoJob, type SubtitleOption } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  createJob(originalFilename: string, subtitleLang: SubtitleOption): VideoJob;
  getJob(id: string): VideoJob | undefined;
  getAllJobs(): VideoJob[];
  updateJob(id: string, updates: Partial<VideoJob>): VideoJob | undefined;
  deleteJob(id: string): boolean;
}

export class MemStorage implements IStorage {
  private jobs: Map<string, VideoJob>;

  constructor() {
    this.jobs = new Map();
  }

  createJob(originalFilename: string, subtitleLang: SubtitleOption = "none"): VideoJob {
    const id = randomUUID();
    const job: VideoJob = {
      id,
      originalFilename,
      status: "uploading",
      progress: 0,
      statusMessage: "Uploading video...",
      subtitleLang,
      createdAt: new Date().toISOString(),
    };
    this.jobs.set(id, job);
    return job;
  }

  getJob(id: string): VideoJob | undefined {
    return this.jobs.get(id);
  }

  getAllJobs(): VideoJob[] {
    return Array.from(this.jobs.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  updateJob(id: string, updates: Partial<VideoJob>): VideoJob | undefined {
    const job = this.jobs.get(id);
    if (!job) return undefined;
    const updated = { ...job, ...updates };
    this.jobs.set(id, updated);
    return updated;
  }

  deleteJob(id: string): boolean {
    return this.jobs.delete(id);
  }
}

export const storage = new MemStorage();
