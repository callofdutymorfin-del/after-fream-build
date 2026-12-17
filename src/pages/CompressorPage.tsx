import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  CloudUpload,
  Eye,
  Film,
  FolderOutput,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import { LtrToken, useI18n } from '../i18n';
import { nativeBridge } from '../services/nativeBridge';
import type {
  ComparisonPreviewResult,
  CompressionJob,
  CompressionModeId,
  CompressorFormatId,
  ImportedVideoMeta,
} from '../types/app';
import {
  buildSafeCompressedFilename,
  estimateCompressedSize,
  formatBytes,
  formatDurationShort,
  reorderListItem,
} from '../utils/appLogic';
import { Button, Card, Dialog, Dropdown, Input, ProgressBar, StatusBadge } from '../components/ui';

export interface CompressorPageProps {
  initialVideo: ImportedVideoMeta | null;
  defaultOutputFolder: string;
  onBack: () => void;
  onNotify: (title: string, description?: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const CompressorPage: React.FC<CompressorPageProps> = ({
  initialVideo,
  defaultOutputFolder,
  onBack,
  onNotify,
}) => {
  const { t, isRtl } = useI18n();
  const [imported, setImported] = useState<ImportedVideoMeta | null>(initialVideo);
  const [mode, setMode] = useState<CompressionModeId>('visually-lossless');
  const [outputFormat, setOutputFormat] = useState<CompressorFormatId>('mp4');
  const [outputFolder, setOutputFolder] = useState(`${defaultOutputFolder}/Compressed`);
  const [dragOver, setDragOver] = useState(false);

  const [queueOpen, setQueueOpen] = useState(true);
  const [jobs, setJobs] = useState<CompressionJob[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [comparePreview, setComparePreview] = useState<ComparisonPreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [splitPercent, setSplitPercent] = useState(50);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!initialVideo) return;
    setImported(initialVideo);
    if (nativeBridge.isNative() && initialVideo.filePath) {
      void nativeBridge.probeVideoFile(initialVideo.filePath).then((probed) => {
        if (!probed) return;
        setImported((prev) =>
          prev && prev.filePath === initialVideo.filePath
            ? {
                ...prev,
                durationSeconds: probed.durationSeconds,
                width: probed.width,
                height: probed.height,
                fps: probed.fps,
                codec: probed.codec,
                bitrateKbps: probed.bitrateKbps,
                audioStreams: probed.audioStreams,
              }
            : prev
        );
      });
    }
  }, [initialVideo]);

  // Subscribe to real FFmpeg `-progress pipe:1` events from Rust backend on Windows
  useEffect(() => {
    let unsub: (() => void) | null = null;
    void nativeBridge
      .subscribeCompressionProgress((ev) => {
        setJobs((prev) =>
          prev.map((j) =>
            j.id === ev.jobId
              ? {
                  ...j,
                  status: ev.status,
                  progress: ev.progress,
                  speedLabel: ev.speedLabel,
                  etaLabel: ev.etaLabel,
                  outputPath: ev.outputPath ?? j.outputPath,
                  outputSizeBytes: ev.outputSizeBytes ?? j.outputSizeBytes,
                  savedPercent: ev.savedPercent ?? j.savedPercent,
                  errorMessage: ev.errorMessage ?? undefined,
                }
              : j
          )
        );
      })
      .then((fn) => {
        unsub = fn;
      });
    return () => unsub?.();
  }, []);

  // Auto-advance next queued job when no job is running/paused
  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === 'running' || j.status === 'paused');
    if (hasActive) return;
    const nextQueued = jobs.find((j) => j.status === 'queued');
    if (!nextQueued) return;

    setJobs((prev) =>
      prev.map((j) =>
        j.id === nextQueued.id ? { ...j, status: 'running', progress: Math.max(j.progress, 5) } : j
      )
    );

    if (nativeBridge.isNative() && nextQueued.inputPath) {
      void nativeBridge
        .queueCompression({
          jobId: nextQueued.id,
          inputPath: nextQueued.inputPath,
          outputFolder: nextQueued.outputFolder,
          mode: nextQueued.mode,
          outputFormat: nextQueued.outputFormat,
          allowOverwrite: false,
        })
        .then((res) => {
          if (res.errorCode) {
            setJobs((prev) =>
              prev.map((j) =>
                j.id === nextQueued.id
                  ? {
                      ...j,
                      status: 'failed',
                      errorMessage: res.detail ?? res.errorCode ?? 'Compression failed',
                    }
                  : j
              )
            );
          }
        });
    }
  }, [jobs]);

  // Web Preview deterministic progress advancement when user explicitly queues a real local file
  useEffect(() => {
    if (nativeBridge.isNative()) return;
    const runningJob = jobs.find((j) => j.status === 'running');
    if (!runningJob) return;
    const timer = window.setInterval(() => {
      setJobs((prev) =>
        prev.map((j) => {
          if (j.id !== runningJob.id || j.status !== 'running') return j;
          const nextProg = Math.min(100, j.progress + 14);
          if (nextProg >= 100) {
            const outSize = j.estimatedOutputBytes ?? j.sourceSizeBytes;
            const savedPct =
              j.sourceSizeBytes > 0
                ? Math.round(((j.sourceSizeBytes - outSize) / j.sourceSizeBytes) * 100)
                : 0;
            return {
              ...j,
              progress: 100,
              status: 'completed',
              etaLabel: '0s',
              outputSizeBytes: outSize,
              savedPercent: savedPct,
            };
          }
          return {
            ...j,
            progress: nextProg,
            speedLabel: 'Preview',
            etaLabel: `${Math.max(1, Math.ceil((100 - nextProg) / 16))}s`,
          };
        })
      );
    }, 450);
    return () => window.clearInterval(timer);
  }, [jobs]);

  const estimate = useMemo(
    () => estimateCompressedSize(imported?.sizeBytes ?? null, mode),
    [imported, mode]
  );

  const predictedOutputFilename = useMemo(
    () => (imported ? buildSafeCompressedFilename(imported.name, outputFormat) : null),
    [imported, outputFormat]
  );

  const readRealVideoFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const first = files[0];
    const objectUrl = URL.createObjectURL(first);
    const ext = first.name.split('.').pop()?.toUpperCase() ?? 'VIDEO';
    const baseMeta: ImportedVideoMeta = {
      name: first.name,
      filePath: `${outputFolder}/${first.name}`,
      sizeBytes: first.size,
      durationSeconds: null,
      width: null,
      height: null,
      fps: null,
      codec: ext,
      bitrateKbps: null,
      audioStreams: 1,
      objectUrl,
    };
    setImported(baseMeta);

    const videoEl = document.createElement('video');
    videoEl.preload = 'metadata';
    videoEl.src = objectUrl;
    videoEl.onloadedmetadata = () => {
      const dur = Number.isFinite(videoEl.duration) ? videoEl.duration : null;
      const bitrateKbps = dur && dur > 0 ? Math.round((first.size * 8) / (dur * 1000)) : null;
      setImported((prev) =>
        prev && prev.objectUrl === objectUrl
          ? {
              ...prev,
              durationSeconds: dur,
              width: videoEl.videoWidth || null,
              height: videoEl.videoHeight || null,
              bitrateKbps,
            }
          : prev
      );
    };

    // If user dropped/selected multiple videos, automatically enqueue the remaining batch items
    if (files.length > 1) {
      const extraJobs: CompressionJob[] = files.slice(1).map((f, idx) => {
        const est = estimateCompressedSize(f.size, mode);
        const safeName = buildSafeCompressedFilename(f.name, outputFormat);
        return {
          id: `job-${Date.now()}-${idx + 1}`,
          fileName: f.name,
          inputPath: `${outputFolder}/${f.name}`,
          outputPath: `${outputFolder}/${safeName}`,
          sourceSizeBytes: f.size,
          estimatedOutputBytes: est.estimatedBytes,
          mode,
          outputFormat,
          outputFolder,
          status: 'queued',
          progress: 0,
          speedLabel: '—',
          etaLabel: '—',
        };
      });
      setJobs((prev) => [...prev, ...extraJobs]);
      setQueueOpen(true);
      onNotify(
        t('compQueueTitle'),
        `Loaded ${first.name} and added ${extraJobs.length} additional file(s) to batch queue.`,
        'info'
      );
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      readRealVideoFiles(e.dataTransfer.files);
    }
  };

  const handleStartCompression = () => {
    if (!imported) {
      onNotify(t('compTitle'), 'Import a video file first to start compression.', 'warning');
      return;
    }
    const safeOutName = buildSafeCompressedFilename(imported.name, outputFormat);
    const hasActive = jobs.some((j) => j.status === 'running' || j.status === 'paused');
    const newJob: CompressionJob = {
      id: `job-${Date.now()}`,
      fileName: imported.name,
      inputPath: imported.filePath ?? `${outputFolder}/${imported.name}`,
      outputPath: `${outputFolder}/${safeOutName}`,
      sourceSizeBytes: imported.sizeBytes,
      estimatedOutputBytes: estimate.estimatedBytes,
      mode,
      outputFormat,
      outputFolder,
      status: hasActive ? 'queued' : 'queued',
      progress: 0,
      speedLabel: '—',
      etaLabel: '—',
    };
    setJobs((prev) => [...prev, newJob]);
    setQueueOpen(true);
    onNotify(
      t('compTitle'),
      `Queued ${imported.name} → ${safeOutName} (${mode})`,
      'info'
    );
  };

  const handleOpenPreview = async () => {
    setCompareOpen(true);
    if (!imported?.filePath || !nativeBridge.isNative()) {
      setComparePreview(null);
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await nativeBridge.generateCompressionPreview(imported.filePath, mode, 1.0);
      setComparePreview(res);
    } finally {
      setLoadingPreview(false);
    }
  };

  const activeRunningJob = jobs.find((j) => j.status === 'running' || j.status === 'paused');

  const handlePauseResumeActive = () => {
    if (!activeRunningJob) return;
    setJobs((prev) =>
      prev.map((j) =>
        j.id === activeRunningJob.id
          ? { ...j, status: j.status === 'running' ? 'paused' : 'running' }
          : j
      )
    );
  };

  const handleCancelJob = (jobId: string) => {
    void nativeBridge.cancelCompression(jobId);
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
    onNotify(t('compTitle'), 'Cancelled compression job and cleaned partial temp output.', 'info');
  };

  const handleMoveJob = (index: number, delta: -1 | 1) => {
    setJobs((prev) => reorderListItem(prev, index, index + delta));
  };

  const handleRetryJob = (jobId: string) => {
    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? { ...j, status: 'queued', progress: 0, errorMessage: undefined, speedLabel: '—', etaLabel: '—' }
          : j
      )
    );
  };

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  const modeCards: Array<{
    id: CompressionModeId;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }> = [
    { id: 'lossless', title: t('compLosslessTitle'), desc: t('compLosslessDesc'), icon: Shield },
    {
      id: 'visually-lossless',
      title: t('compVisuallyTitle'),
      desc: t('compVisuallyDesc'),
      icon: Sparkles,
    },
    { id: 'smart', title: t('compSmartTitle'), desc: t('compSmartDesc'), icon: Zap },
  ];

  return (
    <section
      aria-label={t('compTitle')}
      className="relative flex-1 h-full overflow-y-auto px-8 pt-6 pb-8 flex flex-col gap-5"
    >
      {/* Header matching middle-right reference panel */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('back')}
          className="h-9 w-9 rounded-xl bg-[#141328] border border-[#2C264A] inline-flex items-center justify-center text-[#C4C1D9] hover:text-white hover:border-[#7C3AED]/60 transition-colors cursor-pointer"
        >
          <BackIcon className="w-4 h-4" strokeWidth={1.75} />
        </button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F5F3FF]">{t('compTitle')}</h1>
          <p className="text-[13px] text-[#A5A2BD] mt-0.5">{t('compSubtitle')}</p>
        </div>
      </div>

      {/* Main 2-Column Layout matching middle-right reference */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_1fr] gap-5 items-stretch">
        {/* Left: Large Dashed-Border Drag & Drop Zone / Imported File Card */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={[
            'rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center transition-colors min-h-[300px]',
            dragOver
              ? 'border-[#A855F7] bg-[#7C3AED]/15'
              : 'border-[#332C58] bg-[#100F23]/80 hover:border-[#6E49C9]',
          ].join(' ')}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="video/*,.mp4,.mkv,.mov,.avi,.webm"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                readRealVideoFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />

          {!imported ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center text-center gap-3 cursor-pointer w-full h-full focus-visible:outline-none"
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#9333FF]/30 to-[#536DFF]/20 border border-[#A855F7]/40 flex items-center justify-center shadow-[0_0_32px_-4px_rgba(147,51,255,0.6)]">
                <CloudUpload className="w-8 h-8 text-[#C084FC]" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-base font-semibold text-[#F5F3FF]">{t('compDropTitle')}</p>
                <p className="text-xs text-[#A5A2BD] mt-1">{t('compDropSub')}</p>
              </div>
              <p className="text-[11px] font-mono text-[#77748F] mt-1">
                <LtrToken>{t('compDropFormats')}</LtrToken>
              </p>
            </button>
          ) : (
            <div className="w-full h-full flex flex-col justify-between gap-4">
              <div className="relative rounded-xl overflow-hidden bg-black aspect-video border border-white/10">
                {imported.objectUrl ? (
                  <video
                    src={imported.objectUrl}
                    controls
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Film className="w-10 h-10 text-[#77748F]" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-[#16152B] border border-[#29243F] p-2.5 col-span-2 sm:col-span-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[#77748F] text-[11px]">Source → Safe Output</p>
                    <StatusBadge label={imported.codec ?? 'VIDEO'} tone="purple" />
                  </div>
                  <p className="text-[#F5F3FF] font-semibold truncate mt-0.5">{imported.name}</p>
                  {predictedOutputFilename && (
                    <p className="text-[11px] font-mono text-[#A855F7] truncate mt-0.5">
                      <LtrToken>→ {predictedOutputFilename}</LtrToken>
                    </p>
                  )}
                </div>
                <div className="rounded-xl bg-[#16152B] border border-[#29243F] p-2.5">
                  <p className="text-[#77748F] text-[11px]">Size</p>
                  <p className="text-[#F5F3FF] font-mono tabular-nums mt-0.5">
                    <LtrToken>{formatBytes(imported.sizeBytes)}</LtrToken>
                  </p>
                </div>
                <div className="rounded-xl bg-[#16152B] border border-[#29243F] p-2.5">
                  <p className="text-[#77748F] text-[11px]">Resolution / FPS</p>
                  <p className="text-[#F5F3FF] font-mono tabular-nums mt-0.5">
                    <LtrToken>
                      {imported.width && imported.height
                        ? `${imported.width}×${imported.height}`
                        : '—'}
                      {imported.fps ? ` · ${imported.fps} FPS` : ''}
                    </LtrToken>
                  </p>
                </div>
                <div className="rounded-xl bg-[#16152B] border border-[#29243F] p-2.5">
                  <p className="text-[#77748F] text-[11px]">Duration / Bitrate</p>
                  <p className="text-[#F5F3FF] font-mono tabular-nums mt-0.5">
                    <LtrToken>
                      {formatDurationShort(imported.durationSeconds)} ·{' '}
                      {imported.bitrateKbps ? `${imported.bitrateKbps} kbps` : '—'}
                    </LtrToken>
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t('compReplaceFile')}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Compression Mode Cards + Output Settings + Action Buttons */}
        <div className="flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-semibold text-[#C4C1D9]">{t('compModeHeading')}</p>

            {modeCards.map((item) => {
              const Icon = item.icon;
              const selected = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  aria-pressed={selected}
                  className={[
                    'w-full rounded-2xl px-4 py-3 text-start flex items-center gap-3.5 transition-all cursor-pointer',
                    selected
                      ? 'bg-gradient-to-r from-[#281C54] to-[#191536] border-2 border-[#9333FF] shadow-[0_0_24px_-6px_rgba(147,51,255,0.65)]'
                      : 'bg-[#121225]/90 border border-[#29243F] hover:border-[#534394]',
                  ].join(' ')}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      selected ? 'bg-[#7C3AED]/30 text-[#E9D5FF]' : 'bg-[#19182D] text-[#A5A2BD]'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#F5F3FF]">{item.title}</p>
                    <p className="text-[11.5px] text-[#A5A2BD] mt-0.5">{item.desc}</p>
                  </div>
                </button>
              );
            })}

            {/* Honest technical warning when Lossless is selected */}
            {mode === 'lossless' && (
              <div
                data-testid="af-lossless-warning"
                className="rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/35 px-3.5 py-2.5 flex items-start gap-2.5 text-[11.5px] text-[#FDE68A]"
              >
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" strokeWidth={1.75} />
                <p className="leading-relaxed">{t('compLosslessWarn')}</p>
              </div>
            )}
          </div>

          {/* Output Format & Non-Destructive Output Folder */}
          <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3">
            <Dropdown
              label={t('compOutputFormat')}
              value={outputFormat}
              onChange={(v) => setOutputFormat(v as CompressorFormatId)}
              options={[
                { value: 'mp4', label: 'MP4' },
                { value: 'mkv', label: 'MKV' },
                { value: 'webm', label: 'WebM' },
              ]}
            />
            <Input
              label={t('compOutputFolder')}
              value={outputFolder}
              onChange={(e) => setOutputFolder(e.target.value)}
              helperText={t('compNoOverwriteHint')}
              leftIcon={<FolderOutput className="w-4 h-4" strokeWidth={1.75} />}
            />
          </div>

          {/* Live Estimated Size Readout + Primary Action Buttons */}
          <div className="pt-2 border-t border-white/[0.06] flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#A5A2BD]">{t('compEstimatedSize')}:</span>
              {estimate.estimatedBytes === null ? (
                <span className="font-mono tabular-nums text-[#77748F]">—</span>
              ) : estimate.mayIncrease ? (
                <span className="font-mono tabular-nums text-[#FDE68A]">
                  <LtrToken>
                    ~{formatBytes(estimate.estimatedBytes)} (≥ original)
                  </LtrToken>
                </span>
              ) : (
                <span className="font-mono tabular-nums font-semibold text-[#22C55E]">
                  <LtrToken>
                    ~{formatBytes(estimate.estimatedBytes)} (↓ {Math.abs(estimate.deltaPercent ?? 0)}%)
                  </LtrToken>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="primary"
                className="flex-1 rounded-full"
                onClick={handleStartCompression}
              >
                {t('compActionCompress')}
              </Button>
              <Button
                variant="secondary"
                className="px-5 rounded-full"
                leftIcon={<Eye className="w-4 h-4" strokeWidth={1.75} />}
                onClick={() => void handleOpenPreview()}
              >
                {t('compActionPreview')}
              </Button>
              {activeRunningJob && (
                <>
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label={
                      activeRunningJob.status === 'running'
                        ? t('compActionPause')
                        : t('compActionResume')
                    }
                    onClick={handlePauseResumeActive}
                  >
                    {activeRunningJob.status === 'running' ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                  </Button>
                  <Button
                    variant="danger"
                    size="icon"
                    aria-label={t('cancel')}
                    onClick={() => handleCancelJob(activeRunningJob.id)}
                  >
                    <Square className="w-3.5 h-3.5" />
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Batch Compression Queue */}
      <Card tone="default" padding="none" className="overflow-hidden">
        <button
          type="button"
          aria-expanded={queueOpen}
          onClick={() => setQueueOpen((p) => !p)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-[#F5F3FF] hover:bg-white/[0.03] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <span>{t('compQueueTitle')}</span>
            <StatusBadge label={String(jobs.length)} tone="neutral" />
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#A5A2BD] transition-transform ${queueOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {queueOpen && (
          <div className="px-4 pb-4 pt-2 border-t border-white/[0.06]">
            {jobs.length === 0 ? (
              <p className="text-xs text-[#77748F] py-2">{t('compQueueEmpty')}</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {jobs.map((job, idx) => (
                  <div
                    key={job.id}
                    className="rounded-xl bg-[#0E0D1F] border border-[#29243F] p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[#77748F]">#{idx + 1}</span>
                        <span className="font-medium text-[#F5F3FF] truncate">{job.fileName}</span>
                        <StatusBadge
                          label={job.status}
                          tone={
                            job.status === 'completed'
                              ? 'success'
                              : job.status === 'failed'
                                ? 'recording'
                                : job.status === 'paused'
                                  ? 'warning'
                                  : 'purple'
                          }
                        />
                        {job.status === 'completed' && job.outputSizeBytes != null && (
                          <span className="text-[11px] font-mono text-[#4ADE80] shrink-0">
                            <LtrToken>
                              {formatBytes(job.outputSizeBytes)}
                              {job.savedPercent != null && job.savedPercent > 0
                                ? ` (↓ ${job.savedPercent}%)`
                                : ''}
                            </LtrToken>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-[#A5A2BD] shrink-0">
                        <LtrToken>{job.speedLabel}</LtrToken>
                        <LtrToken>ETA {job.etaLabel}</LtrToken>
                        {job.status === 'queued' && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveJob(idx, -1)}
                              aria-label={`Move ${job.fileName} up`}
                              className="h-6 w-6 rounded-md bg-[#19182D] border border-[#2D274C] inline-flex items-center justify-center text-[#C4C1D9] hover:text-white disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === jobs.length - 1}
                              onClick={() => handleMoveJob(idx, 1)}
                              aria-label={`Move ${job.fileName} down`}
                              className="h-6 w-6 rounded-md bg-[#19182D] border border-[#2D274C] inline-flex items-center justify-center text-[#C4C1D9] hover:text-white disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </>
                        )}
                        {job.status === 'failed' && (
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<RotateCcw className="w-3 h-3" />}
                            onClick={() => handleRetryJob(job.id)}
                          >
                            {t('compRetry')}
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCancelJob(job.id)}
                          aria-label={`Remove ${job.fileName}`}
                          className="h-6 w-6 rounded-md bg-[#19182D] border border-[#2D274C] inline-flex items-center justify-center text-[#A5A2BD] hover:text-[#F43F5E] hover:border-[#F43F5E]/50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {job.errorMessage && (
                      <p className="text-[11px] text-[#FDA4AF]">{job.errorMessage}</p>
                    )}

                    <ProgressBar
                      value={job.progress}
                      showValue
                      tone={job.status === 'completed' ? 'success' : 'purple'}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Before-and-After Comparison Split Slider Dialog */}
      <Dialog
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        maxWidthClass="max-w-2xl"
        title={t('compCompareTitle')}
        footer={
          <Button variant="primary" onClick={() => setCompareOpen(false)}>
            {t('close')}
          </Button>
        }
      >
        <div className="flex flex-col gap-3 py-1">
          <div className="relative aspect-video rounded-xl overflow-hidden border border-[#342D5C] bg-[#080812] select-none">
            <img
              src={
                comparePreview?.afterDataUrl ??
                '/src/assets/images/capture_game_racing_1797512224244.jpg'
              }
              alt={t('compAfter')}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div
              style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
              className="absolute inset-0"
            >
              <img
                src={
                  comparePreview?.beforeDataUrl ??
                  '/src/assets/images/capture_game_racing_1797512224244.jpg'
                }
                alt={t('compBefore')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover brightness-105 contrast-105"
              />
            </div>
            <div
              style={{ left: `${splitPercent}%` }}
              className="absolute inset-y-0 w-0.5 bg-[#A855F7] shadow-[0_0_12px_#A855F7]"
            />
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-[#080812]/80 text-[11px] font-medium text-[#F5F3FF]">
              {t('compBefore')}
            </span>
            <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-[#7C3AED]/85 text-[11px] font-medium text-white">
              {t('compAfter')} ({mode})
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#A5A2BD]">
            <span>
              {loadingPreview
                ? 'Extracting real FFmpeg comparison frames…'
                : comparePreview?.note ??
                  'Drag slider to compare original frame vs target compression profile.'}
            </span>
            <span className="font-mono tabular-nums text-[#C4B5FD]">{splitPercent}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={95}
            value={splitPercent}
            onChange={(e) => setSplitPercent(Number(e.target.value))}
            aria-label={t('compCompareTitle')}
            className="w-full accent-[#7C3AED]"
          />
        </div>
      </Dialog>
    </section>
  );
};
