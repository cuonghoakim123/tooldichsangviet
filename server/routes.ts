import type { Express } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import { join } from "path";
import { existsSync } from "fs";
import { mkdir } from "fs/promises";
import { storage } from "./storage";
import { processVideo, UPLOAD_DIR, OUTPUT_DIR } from "./videoProcessor";
import type { SubtitleOption } from "@shared/schema";

const uploadDir = join(process.cwd(), "uploads");

const multerStorage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    if (!existsSync(uploadDir)) await mkdir(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = file.originalname.split(".").pop() || "mp4";
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage: multerStorage,
  limits: { fileSize: 500 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = [
      "video/mp4",
      "video/webm",
      "video/quicktime",
      "video/x-msvideo",
      "video/x-matroska",
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only video files are allowed"));
    }
  },
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.post("/api/videos/upload", upload.single("video"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No video file provided" });
      }

      const job = storage.createJob(req.file.originalname, "none");
      const videoPath = req.file.path;

      storage.updateJob(job.id, {
        status: "extracting_audio",
        progress: 5,
        statusMessage: "Video uploaded, starting processing...",
      });

      processVideo(job.id, videoPath);

      res.json(job);
    } catch (error: any) {
      console.error("Upload error:", error);
      res.status(500).json({ error: error.message || "Upload failed" });
    }
  });

  app.get("/api/videos/jobs", (_req, res) => {
    const jobs = storage.getAllJobs();
    res.json(jobs);
  });

  app.get("/api/videos/jobs/:id", (req, res) => {
    const job = storage.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }
    res.json(job);
  });

  app.delete("/api/videos/jobs/:id", async (req, res) => {
    const job = storage.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }
    const { unlink } = await import("fs/promises");
    const filesToDelete = [
      `${req.params.id}-vi.mp4`,
      `${req.params.id}-en.mp4`,
      `${req.params.id}-vi-sub.mp4`,
      `${req.params.id}-en-sub.mp4`,
    ];
    for (const f of filesToDelete) {
      await unlink(join(OUTPUT_DIR, f)).catch(() => {});
    }
    storage.deleteJob(req.params.id);
    res.status(204).send();
  });

  app.get("/api/videos/download/:filename", (req, res) => {
    const rawFilename = req.params.filename;
    const safeFilename = rawFilename.replace(/[^a-zA-Z0-9\-]/g, "") + ".mp4";
    const filePath = join(OUTPUT_DIR, safeFilename);

    if (!existsSync(filePath) || !filePath.startsWith(OUTPUT_DIR)) {
      return res.status(404).json({ error: "File not found" });
    }

    res.download(filePath, safeFilename);
  });

  return httpServer;
}
