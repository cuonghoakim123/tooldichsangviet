import { useState, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Upload,
  FileVideo,
  Languages,
  Loader2,
  CheckCircle2,
  XCircle,
  Download,
  Trash2,
  Volume2,
  Mic,
  Globe,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Subtitles,
} from "lucide-react";
import type { VideoJob } from "@shared/schema";

function UploadZone({
  onUpload,
  isUploading,
}: {
  onUpload: (file: File) => void;
  isUploading: boolean;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith("video/")) {
        onUpload(file);
      }
    },
    [onUpload]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        onUpload(file);
        e.target.value = "";
      }
    },
    [onUpload]
  );

  return (
    <div className="space-y-3">
      <div
        data-testid="upload-zone"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !isUploading && fileInputRef.current?.click()}
        className={`
          relative cursor-pointer rounded-md border-2 border-dashed p-12
          transition-all duration-300 ease-out
          ${isDragOver
            ? "border-primary bg-primary/5 scale-[1.01]"
            : "border-muted-foreground/20 hover:border-primary/50 hover:bg-muted/30"
          }
          ${isUploading ? "pointer-events-none opacity-60" : ""}
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          onChange={handleFileSelect}
          className="hidden"
          data-testid="input-video-file"
        />
        <div className="flex flex-col items-center gap-4 text-center">
          {isUploading ? (
            <Loader2 className="h-12 w-12 text-primary animate-spin" />
          ) : (
            <div className="rounded-full bg-primary/10 p-4">
              <Upload className="h-10 w-10 text-primary" />
            </div>
          )}
          <div>
            <p className="text-lg font-semibold">
              {isUploading ? "Uploading video..." : "Drop your video here"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              or click to browse. Supports MP4, WebM, MOV, AVI, MKV (max 500MB)
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-md bg-card px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Volume2 className="h-3.5 w-3.5 text-primary" />
            Dubbed voice
          </span>
          <span>+</span>
          <span className="inline-flex items-center gap-1">
            <Subtitles className="h-3.5 w-3.5 text-primary" />
            Burned subtitles
          </span>
          <span>in both Vietnamese & English</span>
        </div>
      </div>
    </div>
  );
}

function StepIndicator() {
  const steps = [
    { icon: FileVideo, label: "Upload Video", desc: "Drop or select your video" },
    { icon: Mic, label: "Transcribe", desc: "AI listens & transcribes" },
    { icon: Languages, label: "Translate", desc: "Translate to VI & EN" },
    { icon: Volume2, label: "Dub & Export", desc: "Voice + subtitles + merge" },
  ];

  return (
    <div className="flex items-center justify-center gap-2 py-6 flex-wrap">
      {steps.map((step, i) => (
        <div key={step.label} className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-md bg-card px-3 py-2">
            <div className="rounded-full bg-primary/10 p-1.5">
              <step.icon className="h-4 w-4 text-primary" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold leading-tight">{step.label}</p>
              <p className="text-[10px] text-muted-foreground leading-tight">{step.desc}</p>
            </div>
          </div>
          {i < steps.length - 1 && (
            <ArrowRight className="h-4 w-4 text-muted-foreground/40 shrink-0" />
          )}
        </div>
      ))}
    </div>
  );
}

function JobCard({ job, onDelete }: { job: VideoJob; onDelete: (id: string) => void }) {
  const isProcessing = job.status !== "completed" && job.status !== "error";
  const isCompleted = job.status === "completed";
  const isError = job.status === "error";

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className={`rounded-full p-2 shrink-0 ${
              isCompleted
                ? "bg-green-500/10"
                : isError
                ? "bg-destructive/10"
                : "bg-primary/10"
            }`}
          >
            {isProcessing ? (
              <Loader2 className="h-5 w-5 text-primary animate-spin" />
            ) : isCompleted ? (
              <CheckCircle2 className="h-5 w-5 text-green-500" />
            ) : (
              <XCircle className="h-5 w-5 text-destructive" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-medium truncate" data-testid={`text-filename-${job.id}`}>
              {job.originalFilename}
            </p>
            <p
              className={`text-sm mt-0.5 ${
                isError ? "text-destructive" : "text-muted-foreground"
              }`}
              data-testid={`text-status-${job.id}`}
            >
              {job.error || job.statusMessage}
            </p>
          </div>
        </div>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => onDelete(job.id)}
          data-testid={`button-delete-${job.id}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {isProcessing && (
        <div className="mt-3">
          <Progress value={job.progress} className="h-2" data-testid={`progress-${job.id}`} />
          <p className="text-xs text-muted-foreground mt-1 text-right">{job.progress}%</p>
        </div>
      )}

      {isCompleted && (
        <div className="mt-4 space-y-3">
          <Tabs defaultValue="transcript" className="w-full">
            <TabsList className="w-full">
              <TabsTrigger value="transcript" className="flex-1" data-testid="tab-transcript">
                Original
              </TabsTrigger>
              <TabsTrigger value="vi" className="flex-1" data-testid="tab-vi">
                Vietnamese
              </TabsTrigger>
              <TabsTrigger value="en" className="flex-1" data-testid="tab-en">
                English
              </TabsTrigger>
            </TabsList>
            <TabsContent value="transcript">
              <ScrollArea className="h-32 rounded-md border p-3">
                <p className="text-sm whitespace-pre-wrap" data-testid="text-transcript">
                  {job.originalTranscript || "No transcript available"}
                </p>
              </ScrollArea>
            </TabsContent>
            <TabsContent value="vi">
              <ScrollArea className="h-32 rounded-md border p-3">
                <p className="text-sm whitespace-pre-wrap" data-testid="text-translation-vi">
                  {job.translationVi || "No translation available"}
                </p>
              </ScrollArea>
            </TabsContent>
            <TabsContent value="en">
              <ScrollArea className="h-32 rounded-md border p-3">
                <p className="text-sm whitespace-pre-wrap" data-testid="text-translation-en">
                  {job.translationEn || "No translation available"}
                </p>
              </ScrollArea>
            </TabsContent>
          </Tabs>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Download (Dubbed + Subtitles)
            </p>
            <div className="flex gap-2 flex-wrap">
              {job.outputVideoVi && (
                <a href={job.outputVideoVi} download data-testid="button-download-vi">
                  <Button variant="default" size="sm">
                    <Download className="h-4 w-4 mr-1.5" />
                    Vietnamese
                  </Button>
                </a>
              )}
              {job.outputVideoEn && (
                <a href={job.outputVideoEn} download data-testid="button-download-en">
                  <Button variant="secondary" size="sm">
                    <Download className="h-4 w-4 mr-1.5" />
                    English
                  </Button>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Home() {
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);

  const { data: jobs = [], isLoading } = useQuery<VideoJob[]>({
    queryKey: ["/api/videos/jobs"],
    refetchInterval: 3000,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/videos/jobs/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/videos/jobs"] });
    },
  });

  const handleUpload = useCallback(
    async (file: File) => {
      setIsUploading(true);
      try {
        const formData = new FormData();
        formData.append("video", file);

        const res = await fetch("/api/videos/upload", {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Upload failed");
        }

        toast({
          title: "Video uploaded",
          description: "Processing with dubbing + subtitles. Track progress below.",
        });

        queryClient.invalidateQueries({ queryKey: ["/api/videos/jobs"] });
      } catch (error: any) {
        toast({
          title: "Upload failed",
          description: error.message,
          variant: "destructive",
        });
      } finally {
        setIsUploading(false);
      }
    },
    [toast]
  );

  const activeJobs = jobs.filter(
    (j) => j.status !== "completed" && j.status !== "error"
  );
  const completedJobs = jobs.filter((j) => j.status === "completed");
  const failedJobs = jobs.filter((j) => j.status === "error");

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-4 py-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-3">
            <div className="rounded-full bg-primary/10 p-2.5">
              <Globe className="h-7 w-7 text-primary" />
            </div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight" data-testid="text-title">
            Video Translator & Dubbing
          </h1>
          <p className="mt-2 text-muted-foreground max-w-lg mx-auto">
            Upload any video and let AI transcribe, translate, dub, and add subtitles in Vietnamese and English automatically.
          </p>
        </div>

        <StepIndicator />

        <div className="mt-6">
          <UploadZone onUpload={handleUpload} isUploading={isUploading} />
        </div>

        {isLoading && (
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
          </div>
        )}

        {activeJobs.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-4">
              <RefreshCw className="h-4 w-4 text-primary animate-spin" />
              <h2 className="text-lg font-semibold">Processing</h2>
              <Badge variant="secondary">{activeJobs.length}</Badge>
            </div>
            <div className="space-y-3">
              {activeJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onDelete={(id) => deleteMutation.mutate(id)}
                />
              ))}
            </div>
          </div>
        )}

        {completedJobs.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="h-4 w-4 text-green-500" />
              <h2 className="text-lg font-semibold">Completed</h2>
              <Badge variant="secondary">{completedJobs.length}</Badge>
            </div>
            <div className="space-y-3">
              {completedJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onDelete={(id) => deleteMutation.mutate(id)}
                />
              ))}
            </div>
          </div>
        )}

        {failedJobs.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-4">
              <XCircle className="h-4 w-4 text-destructive" />
              <h2 className="text-lg font-semibold">Failed</h2>
              <Badge variant="destructive">{failedJobs.length}</Badge>
            </div>
            <div className="space-y-3">
              {failedJobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onDelete={(id) => deleteMutation.mutate(id)}
                />
              ))}
            </div>
          </div>
        )}

        {!isLoading && jobs.length === 0 && (
          <div className="mt-12 text-center text-muted-foreground">
            <FileVideo className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No videos yet. Upload a video to get started.</p>
          </div>
        )}
      </div>
    </div>
  );
}
