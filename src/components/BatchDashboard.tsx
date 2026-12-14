import { useState, useMemo } from 'react';
import {
  Download,
  Play,
  CloudUpload,
  Trash2,
  XCircle,
  CheckCircle2,
  AlertCircle,
  Search,
  FolderArchive,
  FileVideo,
  FileAudio,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { ConversionJob } from '../types/media';
import { formatBytes, formatDuration, formatSizeDelta } from '../lib/formatters';
import { getFormatById } from '../data/formatsAndPresets';

interface BatchDashboardProps {
  jobs: ConversionJob[];
  driveConnected: boolean;
  onPreviewJob: (job: ConversionJob) => void;
  onCancelJob: (jobId: string) => Promise<void>;
  onDeleteJob: (jobId: string) => Promise<void>;
  onExportToDrive: (job: ConversionJob) => Promise<void>;
  onDownloadZip: (jobIds: string[]) => Promise<void>;
  onRetryJob: (job: ConversionJob) => Promise<void>;
  onClearCompleted: () => Promise<void>;
  onGoToConverter: () => void;
}

export function BatchDashboard({
  jobs,
  driveConnected,
  onPreviewJob,
  onCancelJob,
  onDeleteJob,
  onExportToDrive,
  onDownloadZip,
  onRetryJob,
  onClearCompleted,
  onGoToConverter,
}: BatchDashboardProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'completed' | 'video' | 'audio'>('all');
  const [search, setSearch] = useState('');
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const stats = useMemo(() => {
    const completed = jobs.filter((j) => j.status === 'completed');
    const active = jobs.filter((j) => j.status === 'processing' || j.status === 'queued');
    const totalIn = completed.reduce((acc, j) => acc + j.sourceSizeBytes, 0);
    const totalOut = completed.reduce((acc, j) => acc + (j.outputSizeBytes || 0), 0);
    const saved = Math.max(0, totalIn - totalOut);
    return {
      totalJobs: jobs.length,
      completedCount: completed.length,
      activeCount: active.length,
      savedBytes: saved,
    };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const fmt = getFormatById(job.targetFormat);
      if (filter === 'active' && job.status !== 'processing' && job.status !== 'queued') {
        return false;
      }
      if (filter === 'completed' && job.status !== 'completed') return false;
      if (filter === 'video' && !fmt.supportsVideo) return false;
      if (filter === 'audio' && fmt.supportsVideo) return false;
      if (
        q &&
        !job.sourceName.toLowerCase().includes(q) &&
        !(job.outputName || '').toLowerCase().includes(q) &&
        !job.targetFormat.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [jobs, filter, search]);

  const completedVisibleIds = useMemo(
    () => filteredJobs.filter((j) => j.status === 'completed').map((j) => j.id),
    [filteredJobs]
  );

  const handleZip = async () => {
    if (completedVisibleIds.length === 0) return;
    setZipBusy(true);
    try {
      await onDownloadZip(completedVisibleIds);
    } finally {
      setZipBusy(false);
    }
  };

  const handleDriveExport = async (job: ConversionJob) => {
    setExportingId(job.id);
    try {
      await onExportToDrive(job);
    } finally {
      setExportingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl ios-glass p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Total Files
          </p>
          <p className="font-display text-2xl font-bold text-neutral-900 dark:text-white tabular-nums mt-1">
            {stats.totalJobs}
          </p>
        </div>

        <div className="rounded-2xl ios-glass p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Active Queue
          </p>
          <p className="font-display text-2xl font-bold text-[#007AFF] dark:text-[#0A84FF] tabular-nums mt-1">
            {stats.activeCount}
          </p>
        </div>

        <div className="rounded-2xl ios-glass p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Completed
          </p>
          <p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {stats.completedCount}
          </p>
        </div>

        <div className="rounded-2xl ios-glass p-4">
          <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Space Saved
          </p>
          <p className="font-display text-2xl font-bold text-neutral-900 dark:text-white tabular-nums mt-1">
            {formatBytes(stats.savedBytes)}
          </p>
        </div>
      </div>

      {/* Controls & Batch Actions */}
      <div className="rounded-3xl ios-glass overflow-hidden">
        <div className="px-5 py-4 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/8 overflow-x-auto max-w-full">
            {(
              [
                ['all', 'All'],
                ['active', 'Active'],
                ['completed', 'Completed'],
                ['video', 'Video'],
                ['audio', 'Audio'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === id
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-end">
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search queue..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
              />
            </div>

            {completedVisibleIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleZip()}
                disabled={zipBusy}
                className="min-h-[40px] px-4 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold flex items-center gap-2 hover:opacity-95 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {zipBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FolderArchive className="w-4 h-4" />
                )}
                <span>Download ZIP ({completedVisibleIds.length})</span>
              </button>
            )}

            {stats.completedCount > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="min-h-[40px] px-3.5 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-black/10 cursor-pointer whitespace-nowrap"
              >
                Clear Finished
              </button>
            )}
          </div>
        </div>

        {/* Inline Confirmation Banner for Clear Finished */}
        {confirmClear && (
          <div className="px-5 py-3 bg-amber-500/10 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
              Remove all completed, failed, and canceled conversions from this dashboard?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-black/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmClear(false);
                  await onClearCompleted();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Clear All Finished
              </button>
            </div>
          </div>
        )}

        {/* Job List */}
        {filteredJobs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
              {jobs.length === 0
                ? 'Your conversion queue is empty'
                : 'No conversions match your current filter'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 mb-4">
              {jobs.length === 0
                ? 'Drop video or audio files in the converter studio to start high-speed batch processing.'
                : 'Try switching the status tab or clearing your search query.'}
            </p>
            {jobs.length === 0 && (
              <button
                type="button"
                onClick={onGoToConverter}
                className="min-h-[42px] px-5 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold cursor-pointer"
              >
                Go to Converter
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-black/6 dark:divide-white/8">
            {filteredJobs.map((job) => {
              const targetFmt = getFormatById(job.targetFormat);
              const isBusy = job.status === 'processing' || job.status === 'queued';
              const delta = formatSizeDelta(job.sourceSizeBytes, job.outputSizeBytes);

              return (
                <div
                  key={job.id}
                  className="p-4 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-black/[0.015] dark:hover:bg-white/[0.02] transition-colors"
                >
                  {/* File Identity & Metadata */}
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-2xl bg-black/5 dark:bg-white/8 flex items-center justify-center shrink-0 text-neutral-800 dark:text-neutral-100">
                      {targetFmt.supportsVideo ? (
                        <FileVideo className="w-5 h-5" />
                      ) : (
                        <FileAudio className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                          {job.outputName || job.sourceName}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">
                        <span className="uppercase font-semibold text-neutral-700 dark:text-neutral-300">
                          {job.sourceExtension} → {job.targetFormat}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(job.sourceMetadata.duration)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {formatBytes(job.sourceSizeBytes)}
                          {job.outputSizeBytes ? ` → ${formatBytes(job.outputSizeBytes)}` : ''}
                        </span>
                        {delta && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-sans font-medium">
                              {delta}
                            </span>
                          </>
                        )}
                        {job.presetName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-[#007AFF] dark:text-[#0A84FF]">
                              {job.presetName}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Progress Bar */}
                      {isBusy && (
                        <div className="mt-2.5 max-w-md">
                          <div className="flex items-center justify-between text-[11px] font-mono text-neutral-600 dark:text-neutral-300 mb-1">
                            <span>
                              {job.status === 'queued'
                                ? 'Queued'
                                : `Converting · ${job.speed || 'Processing'}`}
                              {job.etaSeconds ? ` · ${job.etaSeconds}s left` : ''}
                            </span>
                            <span className="font-semibold">{job.progress}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#007AFF] dark:bg-[#0A84FF] transition-all duration-200"
                              style={{ width: `${Math.max(4, job.progress)}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {job.status === 'failed' && (
                        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{job.error || 'Conversion failed'}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Status & Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {job.status === 'completed' && (
                      <>
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 mr-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Ready</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => onPreviewJob(job)}
                          className="min-h-[38px] px-3 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDriveExport(job)}
                          disabled={exportingId === job.id}
                          title={driveConnected ? 'Save to Google Drive' : 'Connect Google Drive'}
                          className="min-h-[38px] px-3 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {exportingId === job.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CloudUpload
                              className={`w-3.5 h-3.5 ${
                                job.driveExportedId ? 'text-emerald-500' : ''
                              }`}
                            />
                          )}
                          <span>{job.driveExportedId ? 'In Drive' : 'Drive'}</span>
                        </button>

                        <a
                          href={`/api/files/output/${job.id}?download=1`}
                          download={job.outputName}
                          className="min-h-[38px] px-3.5 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-95"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                      </>
                    )}

                    {isBusy && (
                      <button
                        type="button"
                        onClick={() => void onCancelJob(job.id)}
                        className="min-h-[38px] px-3 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-1.5 hover:bg-red-500/20 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}

                    {(job.status === 'failed' || job.status === 'canceled') && (
                      <button
                        type="button"
                        onClick={() => void onRetryJob(job)}
                        className="min-h-[38px] px-3 rounded-xl bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void onDeleteJob(job.id)}
                      aria-label={`Remove ${job.sourceName}`}
                      className="w-[38px] h-[38px] rounded-xl bg-black/5 dark:bg-white/8 text-neutral-500 hover:text-red-500 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
