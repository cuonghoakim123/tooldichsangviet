# Video Translator & Dubbing

## Overview
AI-powered video translation and dubbing application. Users upload videos, and the app:
1. Extracts audio from the video (ffmpeg)
2. Transcribes audio to text (OpenAI gpt-4o-mini-transcribe, text format)
3. Creates timed subtitle segments using AI (gpt-5.2)
4. Translates text and subtitle segments to Vietnamese and English (gpt-5.2)
5. Generates dubbed voice audio (OpenAI gpt-audio)
6. Merges new audio + burned subtitles with original video in one step (ffmpeg)
7. Provides download links for dubbed videos (each with matching-language subtitles)

## Tech Stack
- **Frontend**: React + TypeScript, Vite, TailwindCSS, shadcn/ui, TanStack Query
- **Backend**: Express.js, multer (file upload), ffmpeg (video processing)
- **AI**: OpenAI via Replit AI Integrations (transcription, translation, TTS)
- **Routing**: wouter

## Project Structure
- `client/src/pages/home.tsx` - Main upload and job tracking page
- `server/routes.ts` - API endpoints for upload, job status, download
- `server/videoProcessor.ts` - Video processing pipeline
- `server/storage.ts` - In-memory job storage
- `shared/schema.ts` - Shared types and schemas
- `uploads/` - Uploaded video files (deleted after processing)
- `outputs/` - Processed dubbed videos

## Key Endpoints
- `POST /api/videos/upload` - Upload video (multipart form)
- `GET /api/videos/jobs` - List all jobs
- `GET /api/videos/jobs/:id` - Get job status
- `DELETE /api/videos/jobs/:id` - Delete job and output files
- `GET /api/videos/download/:filename` - Download dubbed video

## Processing Pipeline
Each output video has both dubbed voice AND burned subtitles in the matching language:
- Vietnamese video = Vietnamese dubbed audio + Vietnamese subtitles
- English video = English dubbed audio + English subtitles
Subtitles are always included, no user selection needed.

## Environment
- Uses Replit AI Integrations for OpenAI (no API key needed)
- ffmpeg available in NixOS environment
- Max upload size: 500MB
