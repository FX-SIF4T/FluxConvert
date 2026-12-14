import { useState } from 'react';
import { X, Download, CloudUpload, CheckCircle2, Loader2 } from 'lucide-react';
import type { ConversionJob } from '../types/media';
import { formatBytes, formatDuration, formatSizeDelta } from '../lib/formatters';
import { getFormatById } from '../data/formatsAndPresets';

interface MediaPreviewModalProps {
  job: ConversionJob | null;
  onClose: () => void;
  onExportToDrive: (job: ConversionJob) => Promise<void>;
  driveConnected: boolean;
}

export function MediaPreviewModal({
  job,
  onClose,
  onExportToDrive,
  driveConnected,
}: MediaPreviewModalProps) {
  const [viewSource, setViewSource] = useState<'output' | 'source'>('output');
  const [exporting, setExporting] = useState(false);

  if (!job) return null;

  const targetFmt = getFormatById(job.targetFormat);
  const showingOutput = viewSource === 'output' && job.status === 'completed';
  const mediaUrl = showingOutput
    ? `/api/files/output/${job.id}`
    : `/api/files/source/${job.sourceFileId}`;

  const isVideoPlayer = showingOutput ? targetFmt.supportsVideo : job.sourceMetadata.hasVideo;
  const delta = formatSizeDelta(job.sourceSizeBytes, job.outputSizeBytes);

  const handleDriveExport = async () => {
    setExporting(true);
    try {
      await onExportToDrive(job);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-md p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl ios-glass-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Media preview"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-black/8 dark:border-white/10">
          <div className="min-w-0 pr-4">
            <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white truncate">
              {showingOutput ? job.outputName : job.sourceName}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
              {formatDuration(job.sourceMetadata.duration)} ·{' '}
              {showingOutput ? formatBytes(job.outputSizeBytes) : formatBytes(job.sourceSizeBytes)}
              {showingOutput && delta ? ` · ${delta}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-600 dark:text-neutral-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Switch Source vs Output */}
        {job.status === 'completed' && (
          <div className="px-5 pt-3 flex items-center justify-center">
            <div className="inline-flex p-1 rounded-xl bg-black/5 dark:bg-white/8">
              <button
                type="button"
                onClick={() => setViewSource('output')}
                className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  viewSource === 'output'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Converted ({job.targetFormat.toUpperCase()})
              </button>
              <button
                type="button"
                onClick={() => setViewSource('source')}
                className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  viewSource === 'source'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Original ({job.sourceExtension.toUpperCase()})
              </button>
            </div>
          </div>
        )}

        {/* Media Viewport */}
        <div className="p-5">
          <div className="rounded-2xl overflow-hidden bg-black/90 flex items-center justify-center min-h-[200px]">
            {showingOutput && job.targetFormat === 'gif' ? (
              <img
                src={mediaUrl}
                alt={job.outputName || 'Converted GIF'}
                className="max-h-[340px] w-auto object-contain"
              />
            ) : isVideoPlayer ? (
              <video
                key={mediaUrl}
                src={mediaUrl}
                controls
                playsInline
                className="w-full max-h-[340px]"
              />
            ) : (
              <div className="w-full p-6 flex flex-col items-center gap-4">
                <p className="text-xs font-mono text-neutral-400">
                  Audio Preview · {showingOutput ? job.targetFormat.toUpperCase() : job.sourceExtension.toUpperCase()}
                </p>
                <audio key={mediaUrl} src={mediaUrl} controls className="w-full" />
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        {job.status === 'completed' && (
          <div className="px-5 py-4 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleDriveExport}
              disabled={exporting}
              className="min-h-[42px] px-4 rounded-xl bg-black/5 dark:bg-white/10 text-xs sm:text-sm font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {exporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : job.driveExportedId ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              <span>
                {job.driveExportedId
                  ? 'Saved to Drive'
                  : driveConnected
                    ? 'Save to Google Drive'
                    : 'Connect & Save to Drive'}
              </span>
            </button>

            <a
              href={`/api/files/output/${job.id}?download=1`}
              download={job.outputName}
              className="min-h-[42px] px-5 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 hover:opacity-95 transition-opacity"
            >
              <Download className="w-4 h-4" />
              <span>Download File</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
