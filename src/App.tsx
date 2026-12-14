import { useState, useEffect, useRef, useCallback } from 'react';
import {
  UploadCloud,
  Sun,
  Moon,
  SlidersHorizontal,
  Play,
  Download,
  Trash2,
  Link2,
  Cloud,
  FileVideo,
  FileAudio,
  Smartphone,
  Monitor,
  Sparkles,
  Loader2,
  ArrowRight,
  Layers,
  LayoutGrid,
  Wand2,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ConversionJob,
  ConversionOptions,
  DriveFileItem,
  MediaPreset,
  SourceFileRecord,
} from './types/media';
import {
  BUILT_IN_PRESETS,
  DEFAULT_CONVERSION_OPTIONS,
  getFormatById,
} from './data/formatsAndPresets';
import { formatBytes, formatDuration } from './lib/formatters';
import {
  getDriveAccessToken,
  initDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from './lib/googleDrive';
import { FormatSelectorPair } from './components/FormatSelectorPair';
import { ConversionOptionsSheet } from './components/ConversionOptionsSheet';
import { MediaPreviewModal } from './components/MediaPreviewModal';
import { GoogleDriveBrowser } from './components/GoogleDriveBrowser';
import { PresetsGallery } from './components/PresetsGallery';
import { BatchDashboard } from './components/BatchDashboard';

type AppTab = 'converter' | 'dashboard' | 'presets' | 'drive';

interface StagedItem {
  source: SourceFileRecord;
  targetFormat: string;
  presetId?: string;
  presetName?: string;
  options: ConversionOptions;
}

const CUSTOM_PRESETS_KEY = 'fluxconvert_custom_presets_v1';
const THEME_KEY = 'fluxconvert_theme';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('converter');
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return document.documentElement.classList.contains('dark');
  });

  // Format & preset state
  const [sourceFormat, setSourceFormat] = useState<string>('any');
  const [targetFormat, setTargetFormat] = useState<string>('mp3');
  const [activePreset, setActivePreset] = useState<MediaPreset | null>(null);
  const [globalOptions, setGlobalOptions] = useState<ConversionOptions>(DEFAULT_CONVERSION_OPTIONS);
  const [customPresets, setCustomPresets] = useState<MediaPreset[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
      return raw ? (JSON.parse(raw) as MediaPreset[]) : [];
    } catch {
      return [];
    }
  });

  // Staged local/cloud files ready to convert + live jobs
  const [stagedItems, setStagedItems] = useState<StagedItem[]>([]);
  const [jobs, setJobs] = useState<ConversionJob[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isStartingBatch, setIsStartingBatch] = useState(false);
  const [sampleLoading, setSampleLoading] = useState<'video' | 'audio' | null>(null);

  // URL import popover
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [remoteUrl, setRemoteUrl] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);

  // Options modal & Preview modal
  const [optionsModalTarget, setOptionsModalTarget] = useState<{
    mode: 'global' | 'staged';
    sourceId?: string;
  } | null>(null);
  const [previewJob, setPreviewJob] = useState<ConversionJob | null>(null);

  // Google Drive Auth state
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isSigningInDrive, setIsSigningInDrive] = useState(false);

  // Feedback toast
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setBanner({ type, text });
    window.setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  // Theme sync
  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
        localStorage.setItem(THEME_KEY, 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem(THEME_KEY, 'light');
      }
      return next;
    });
  };

  // Persist custom presets
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      // ignore storage quota errors
    }
  }, [customPresets]);

  // Firebase Auth listener for Google Drive
  useEffect(() => {
    const unsubscribe = initDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveToken(token);
      },
      (user) => {
        setDriveUser(user);
        setDriveToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Live SSE job progress subscription
  useEffect(() => {
    const eventSource = new EventSource('/api/jobs/stream');
    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'jobs_update' && Array.isArray(data.jobs)) {
          setJobs(data.jobs);
          setPreviewJob((curr) =>
            curr ? data.jobs.find((j: ConversionJob) => j.id === curr.id) || curr : null
          );
        }
      } catch {
        // ignore heartbeat parse
      }
    };
    return () => eventSource.close();
  }, []);

  const addSourcesToStage = useCallback(
    (files: SourceFileRecord[]) => {
      setStagedItems((prev) => {
        const nextItems: StagedItem[] = files.map((file) => {
          // Smart default: if source is video and target is video, or audio -> audio, keep targetFormat
          return {
            source: file,
            targetFormat,
            presetId: activePreset?.id,
            presetName: activePreset?.name,
            options: { ...globalOptions },
          };
        });
        return [...nextItems, ...prev];
      });
    },
    [targetFormat, activePreset, globalOptions]
  );

  // When global targetFormat or preset changes, update staged items that haven't been individually customized
  const handleSelectTargetFormat = (fmt: string) => {
    setTargetFormat(fmt);
    setActivePreset(null);
    setStagedItems((prev) =>
      prev.map((item) => ({
        ...item,
        targetFormat: fmt,
        presetId: undefined,
        presetName: undefined,
      }))
    );
  };

  const handleApplyPreset = (preset: MediaPreset) => {
    setActivePreset(preset);
    setTargetFormat(preset.targetFormat);
    setGlobalOptions({ ...preset.options });
    setStagedItems((prev) =>
      prev.map((item) => ({
        ...item,
        targetFormat: preset.targetFormat,
        presetId: preset.id,
        presetName: preset.name,
        options: { ...preset.options },
      }))
    );
    showToast('success', `Applied preset: ${preset.name}`);
  };

  // File upload handler
  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      for (const file of arr) {
        formData.append('files', file);
      }

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      addSourcesToStage(data.files as SourceFileRecord[]);
      showToast('success', `Added ${data.files.length} media file(s) to queue`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleLoadSample = async (kind: 'video' | 'audio') => {
    setSampleLoading(kind);
    try {
      const res = await fetch('/api/media/sample', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate sample');

      if (kind === 'video' && getFormatById(targetFormat).category === 'audio') {
        // Keep MP3 or switch? Converting video -> MP3 or MP4 both work!
      }
      addSourcesToStage([data.file as SourceFileRecord]);
      showToast('success', `Loaded sample ${kind} clip`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not load sample');
    } finally {
      setSampleLoading(null);
    }
  };

  const handleImportUrl = async () => {
    if (!remoteUrl.trim()) return;
    setImportingUrl(true);
    try {
      const res = await fetch('/api/media/import-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: remoteUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'URL import failed');

      addSourcesToStage([data.file as SourceFileRecord]);
      setRemoteUrl('');
      setShowUrlModal(false);
      showToast('success', `Imported ${data.file.originalName}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'URL import failed');
    } finally {
      setImportingUrl(false);
    }
  };

  const handleDriveSignIn = async () => {
    setIsSigningInDrive(true);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setDriveUser(user);
      setDriveToken(accessToken);
      showToast('success', 'Connected Google Drive');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setIsSigningInDrive(false);
    }
  };

  const handleDriveSignOut = async () => {
    await signOutGoogleDrive();
    setDriveUser(null);
    setDriveToken(null);
    showToast('success', 'Disconnected Google Drive');
  };

  const handleImportDriveFile = async (driveFile: DriveFileItem) => {
    const token = driveToken || getDriveAccessToken();
    if (!token) {
      await handleDriveSignIn();
      return;
    }

    try {
      const res = await fetch('/api/media/import-drive', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fileId: driveFile.id,
          fileName: driveFile.name,
          mimeType: driveFile.mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to import Drive file');

      addSourcesToStage([data.file as SourceFileRecord]);
      setActiveTab('converter');
      showToast('success', `Imported "${driveFile.name}" from Google Drive`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Drive import failed');
    }
  };

  const handleStartBatch = async () => {
    if (stagedItems.length === 0) return;
    setIsStartingBatch(true);
    try {
      const payload = {
        items: stagedItems.map((item) => ({
          sourceFileId: item.source.id,
          targetFormat: item.targetFormat,
          presetId: item.presetId,
          presetName: item.presetName,
          options: item.options,
        })),
      };

      const res = await fetch('/api/jobs/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue conversions');

      setStagedItems([]);
      showToast('success', `Started converting ${data.jobs.length} file(s)`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Conversion failed to start');
    } finally {
      setIsStartingBatch(false);
    }
  };

  const handleCancelJob = async (jobId: string) => {
    await fetch(`/api/jobs/${jobId}/cancel`, { method: 'POST' });
  };

  const handleDeleteJob = async (jobId: string) => {
    await fetch(`/api/jobs/${jobId}`, { method: 'DELETE' });
  };

  const handleRetryJob = async (job: ConversionJob) => {
    try {
      const res = await fetch('/api/jobs/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              sourceFileId: job.sourceFileId,
              targetFormat: job.targetFormat,
              presetId: job.presetId,
              presetName: job.presetName,
              options: job.options,
            },
          ],
        }),
      });
      if (!res.ok) throw new Error('Retry failed');
      showToast('success', `Re-queued ${job.sourceName}`);
    } catch {
      showToast('error', 'Source file expired; please re-upload the file.');
    }
  };

  const handleClearCompleted = async () => {
    const finished = jobs.filter(
      (j) => j.status === 'completed' || j.status === 'failed' || j.status === 'canceled'
    );
    await Promise.all(finished.map((j) => fetch(`/api/jobs/${j.id}`, { method: 'DELETE' })));
    showToast('success', 'Cleared finished conversions');
  };

  const handleDownloadZip = async (jobIds: string[]) => {
    try {
      const res = await fetch('/api/files/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobIds }),
      });
      if (!res.ok) throw new Error('Could not build ZIP archive');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fluxconvert_batch.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'ZIP download failed');
    }
  };

  const handleExportToDrive = async (job: ConversionJob) => {
    let token = driveToken || getDriveAccessToken();
    if (!token) {
      try {
        const res = await signInWithGoogleDrive();
        setDriveUser(res.user);
        setDriveToken(res.accessToken);
        token = res.accessToken;
      } catch {
        showToast('error', 'Sign in with Google Drive to export files.');
        return;
      }
    }

    try {
      const res = await fetch(`/api/drive/export/${job.id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Drive export failed');
      showToast('success', `Saved "${job.outputName}" to Google Drive`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Drive export failed');
    }
  };

  const activeJobsCount = jobs.filter(
    (j) => j.status === 'processing' || j.status === 'queued'
  ).length;
  const recentJobs = jobs.slice(0, 6);
  const exportedToDriveJobs = jobs.filter((j) => Boolean(j.driveExportedId));

  const currentOptionsTarget = optionsModalTarget
    ? optionsModalTarget.mode === 'staged'
      ? stagedItems.find((i) => i.source.id === optionsModalTarget.sourceId)
      : null
    : null;

  return (
    <div className="min-h-screen flex flex-col relative overflow-x-hidden pb-20 md:pb-8">
      {/* Subtle Ambient iOS Wallpaper Backdrop */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-36 left-1/4 w-[520px] h-[520px] rounded-full bg-[#007AFF]/[0.07] dark:bg-[#0A84FF]/[0.11] blur-[120px]" />
        <div className="absolute top-1/3 -right-24 w-[440px] h-[440px] rounded-full bg-[#EF4444]/[0.05] dark:bg-[#FF453A]/[0.08] blur-[120px]" />
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/*,audio/*,.mkv,.avi,.mov,.flv,.wmv,.m4v,.webm,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.wma,.aiff,.ac3"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void handleUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Top Bar Contract (3 zones: Brand wordmark — Nav links — Primary action) */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 ios-glass border-x-0 border-t-0 px-4 sm:px-8 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => setActiveTab('converter')}
          className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-neutral-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          FluxConvert
        </button>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {(
            [
              ['converter', 'Converter'],
              ['dashboard', `Dashboard${jobs.length ? ` (${jobs.length})` : ''}`],
              ['presets', 'Presets'],
              ['drive', 'Google Drive'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === id
                  ? 'border-[#007AFF] dark:border-[#0A84FF] text-neutral-900 dark:text-white font-semibold'
                  : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer transition-colors"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-4 rounded-full bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs sm:text-sm font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Add Files
          </button>
        </div>
      </header>

      {/* Status Toast Banner */}
      {banner && (
        <div className="fixed top-18 right-4 left-4 sm:left-auto sm:w-96 z-50">
          <div
            className={`rounded-2xl ios-glass-elevated px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
              banner.type === 'error'
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {banner.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Dismiss notification"
              className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 sm:pt-10 pb-8">
        {activeTab === 'converter' && (
          <div className="space-y-8">
            {/* Hero & Screenshot-Inspired Dual Format Selector */}
            <section className="text-center space-y-6">
              <div className="max-w-2xl mx-auto space-y-2.5">
                <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-900 dark:text-white [text-wrap:balance]">
                  {getFormatById(targetFormat).label} &amp; Media Converter
                </h1>
                <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-400 max-w-xl mx-auto">
                  Convert video and audio files in batch with mobile and desktop presets, real-time progress tracking, and Google Drive sync.
                </p>
              </div>

              <FormatSelectorPair
                sourceFormat={sourceFormat}
                targetFormat={targetFormat}
                activePreset={activePreset}
                customPresets={customPresets}
                onChangeSourceFormat={setSourceFormat}
                onChangeTargetFormat={handleSelectTargetFormat}
                onSelectPreset={handleApplyPreset}
              />

              {/* Quick Preset & Options Strip */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {BUILT_IN_PRESETS.slice(0, 5).map((preset) => {
                  const isActive = activePreset?.id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white shadow-sm'
                          : 'ios-glass text-neutral-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {preset.category === 'mobile' ? (
                        <Smartphone className="w-3.5 h-3.5" />
                      ) : preset.category === 'desktop' ? (
                        <Monitor className="w-3.5 h-3.5" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>{preset.name}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setOptionsModalTarget({ mode: 'global' })}
                  className="min-h-[38px] px-3.5 rounded-full ios-glass text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Codec &amp; Trim Options</span>
                </button>
              </div>
            </section>

            {/* Drag-and-Drop Multi-File Upload Zone */}
            <section
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void handleUploadFiles(e.dataTransfer.files);
                }
              }}
              className={`rounded-3xl ios-glass p-6 sm:p-10 text-center transition-all ${
                isDragging
                  ? 'ring-2 ring-[#007AFF] dark:ring-[#0A84FF] scale-[1.01] bg-[#007AFF]/5'
                  : ''
              }`}
            >
              <div className="max-w-lg mx-auto space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center mx-auto">
                  {isUploading ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : (
                    <UploadCloud className="w-7 h-7" />
                  )}
                </div>

                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-neutral-900 dark:text-white">
                    {isUploading
                      ? 'Analyzing media streams...'
                      : 'Drop video or audio files here'}
                  </h2>
                  <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                    Batch upload up to 20 files at once (MP4, MOV, MKV, WEBM, MP3, WAV, FLAC, M4A)
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    className="min-h-[44px] px-5 rounded-2xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-sm font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Select Local Files</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('drive')}
                    className="min-h-[44px] px-4 rounded-2xl bg-black/5 dark:bg-white/10 text-sm font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-2 cursor-pointer"
                  >
                    <Cloud className="w-4 h-4" />
                    <span>{driveToken ? 'Browse Drive' : 'Google Drive'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowUrlModal(true)}
                    className="min-h-[44px] px-4 rounded-2xl bg-black/5 dark:bg-white/10 text-sm font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-2 cursor-pointer"
                  >
                    <Link2 className="w-4 h-4" />
                    <span>From URL</span>
                  </button>
                </div>

                {/* Quick Real Sample Clips */}
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                  <span>Need a test clip?</span>
                  <button
                    type="button"
                    onClick={() => void handleLoadSample('video')}
                    disabled={sampleLoading !== null}
                    className="font-semibold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {sampleLoading === 'video' ? 'Generating MP4...' : 'Load Sample Video'}
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => void handleLoadSample('audio')}
                    disabled={sampleLoading !== null}
                    className="font-semibold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {sampleLoading === 'audio' ? 'Generating WAV...' : 'Load Sample Audio'}
                  </button>
                </div>
              </div>
            </section>

            {/* Staged Batch Files Ready to Convert */}
            {stagedItems.length > 0 && (
              <section className="rounded-3xl ios-glass overflow-hidden">
                <div className="px-5 py-4 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                      Ready to Convert ({stagedItems.length})
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Adjust individual output formats or start the whole batch at once
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStagedItems([])}
                      className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      Clear Queue
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStartBatch()}
                      disabled={isStartingBatch}
                      className="min-h-[42px] px-5 rounded-xl bg-[#EF4444] dark:bg-[#FF453A] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer shadow-sm shadow-[#EF4444]/25 disabled:opacity-60"
                    >
                      {isStartingBatch ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowRight className="w-4 h-4" />
                      )}
                      <span>Convert Batch ({stagedItems.length})</span>
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-black/6 dark:divide-white/8">
                  {stagedItems.map((item) => {
                    const isVideo = item.source.metadata.hasVideo;
                    return (
                      <div
                        key={item.source.id}
                        className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-black/5 dark:bg-white/8 flex items-center justify-center shrink-0 text-neutral-700 dark:text-neutral-200">
                            {isVideo ? (
                              <FileVideo className="w-5 h-5" />
                            ) : (
                              <FileAudio className="w-5 h-5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                              {item.source.originalName}
                            </p>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                              {formatBytes(item.source.sizeBytes)} ·{' '}
                              {formatDuration(item.source.metadata.duration)}
                              {item.source.metadata.width
                                ? ` · ${item.source.metadata.width}×${item.source.metadata.height}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={item.targetFormat}
                            onChange={(e) => {
                              const nextFmt = e.target.value;
                              setStagedItems((prev) =>
                                prev.map((entry) =>
                                  entry.source.id === item.source.id
                                    ? {
                                        ...entry,
                                        targetFormat: nextFmt,
                                        presetId: undefined,
                                        presetName: undefined,
                                      }
                                    : entry
                                )
                              );
                            }}
                            aria-label={`Target format for ${item.source.originalName}`}
                            className="h-9 px-2.5 rounded-xl bg-black/5 dark:bg-white/10 border border-black/10 dark:border-white/10 text-xs font-mono font-semibold uppercase text-neutral-900 dark:text-white focus:outline-none"
                          >
                            <optgroup label="Audio">
                              <option value="mp3">MP3</option>
                              <option value="m4a">M4A</option>
                              <option value="wav">WAV</option>
                              <option value="flac">FLAC</option>
                              <option value="aac">AAC</option>
                              <option value="opus">OPUS</option>
                              <option value="ogg">OGG</option>
                              <option value="alac">ALAC</option>
                              <option value="aiff">AIFF</option>
                              <option value="wma">WMA</option>
                              <option value="ac3">AC3</option>
                            </optgroup>
                            <optgroup label="Video">
                              <option value="mp4">MP4</option>
                              <option value="mov">MOV</option>
                              <option value="webm">WEBM</option>
                              <option value="mkv">MKV</option>
                              <option value="m4v">M4V</option>
                              <option value="avi">AVI</option>
                              <option value="gif">GIF</option>
                            </optgroup>
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              setOptionsModalTarget({
                                mode: 'staged',
                                sourceId: item.source.id,
                              })
                            }
                            aria-label={`Edit options for ${item.source.originalName}`}
                            className="w-9 h-9 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-black/10 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setStagedItems((prev) =>
                                prev.filter((entry) => entry.source.id !== item.source.id)
                              )
                            }
                            aria-label={`Remove ${item.source.originalName}`}
                            className="w-9 h-9 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-500 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Live Recent Conversions Preview right below Converter */}
            {recentJobs.length > 0 && (
              <section className="rounded-3xl ios-glass overflow-hidden">
                <div className="px-5 py-4 border-b border-black/8 dark:border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                      Active &amp; Recent Conversions
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Real-time progress, preview, and instant download
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('dashboard')}
                    className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Open Full Dashboard
                  </button>
                </div>

                <div className="divide-y divide-black/6 dark:divide-white/8">
                  {recentJobs.map((job) => (
                    <div
                      key={job.id}
                      className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                            {job.outputName || job.sourceName}
                          </p>
                          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400 uppercase shrink-0">
                            {job.sourceExtension} → {job.targetFormat}
                          </span>
                        </div>

                        {(job.status === 'processing' || job.status === 'queued') && (
                          <div className="mt-2">
                            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mb-1">
                              <span>
                                {job.status === 'queued'
                                  ? 'Queued'
                                  : `Processing ${job.speed || ''}`}
                              </span>
                              <span>{job.progress}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#007AFF] dark:bg-[#0A84FF] transition-all duration-200"
                                style={{ width: `${Math.max(4, job.progress)}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {job.status === 'completed' && (
                          <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {formatBytes(job.sourceSizeBytes)} → {formatBytes(job.outputSizeBytes)} ·
                            Ready
                          </p>
                        )}

                        {job.status === 'failed' && (
                          <p className="text-xs text-red-500 mt-0.5 truncate">{job.error}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {job.status === 'completed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewJob(job)}
                              className="min-h-[38px] px-3 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-neutral-800 dark:text-neutral-100 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <a
                              href={`/api/files/output/${job.id}?download=1`}
                              download={job.outputName}
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Selected Format Documentation Card (inspired by bottom card of screenshot) */}
            <section className="rounded-3xl ios-glass p-5 sm:p-6 flex items-start gap-4">
              <div className="w-11 h-11 rounded-2xl bg-[#EF4444]/12 dark:bg-[#FF453A]/15 text-[#EF4444] dark:text-[#FF453A] flex items-center justify-center shrink-0">
                {getFormatById(targetFormat).category === 'video' ? (
                  <FileVideo className="w-5 h-5" />
                ) : (
                  <FileAudio className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-neutral-900 dark:text-white">
                  {getFormatById(targetFormat).label} — {getFormatById(targetFormat).fullName}
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                  {getFormatById(targetFormat).description}
                </p>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white">
                Batch Queue &amp; File Dashboard
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                Track active conversions, compare quality, download ZIP bundles, or export to Google Drive.
              </p>
            </div>

            <BatchDashboard
              jobs={jobs}
              driveConnected={Boolean(driveToken)}
              onPreviewJob={(job) => setPreviewJob(job)}
              onCancelJob={handleCancelJob}
              onDeleteJob={handleDeleteJob}
              onExportToDrive={handleExportToDrive}
              onDownloadZip={handleDownloadZip}
              onRetryJob={handleRetryJob}
              onClearCompleted={handleClearCompleted}
              onGoToConverter={() => setActiveTab('converter')}
            />
          </div>
        )}

        {activeTab === 'presets' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white">
                Mobile &amp; Desktop Presets
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                Apply tuned profiles for iOS, Android, Reels, 4K desktops, and lossless audio—or create your own.
              </p>
            </div>

            <PresetsGallery
              builtInPresets={BUILT_IN_PRESETS}
              customPresets={customPresets}
              activePresetId={activePreset?.id || null}
              onApplyPreset={(preset) => {
                handleApplyPreset(preset);
                setActiveTab('converter');
              }}
              onDeleteCustomPreset={(id) => {
                setCustomPresets((prev) => prev.filter((p) => p.id !== id));
                showToast('success', 'Deleted custom preset');
              }}
              onCreateNewPreset={() => setOptionsModalTarget({ mode: 'global' })}
            />
          </div>
        )}

        {activeTab === 'drive' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white">
                Cloud Storage Integration
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                Import media directly from Google Drive and save converted outputs back to your Drive.
              </p>
            </div>

            <GoogleDriveBrowser
              user={driveUser}
              accessToken={driveToken}
              isSigningIn={isSigningInDrive}
              onSignIn={handleDriveSignIn}
              onSignOut={handleDriveSignOut}
              onImportDriveFile={handleImportDriveFile}
              exportedJobs={exportedToDriveJobs}
            />
          </div>
        )}
      </main>

      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 border-t border-black/6 dark:border-white/8 text-center">
        <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
          FluxConvert by Sifat
        </p>
      </footer>

      {/* Mobile Bottom Tab Bar (Thumb Zone, <= 60px height to respect 15% sticky cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] ios-glass border-x-0 border-b-0 grid grid-cols-4 items-center px-2"
      >
        {(
          [
            { id: 'converter', label: 'Convert', icon: Wand2 },
            {
              id: 'dashboard',
              label: activeJobsCount ? `Queue (${activeJobsCount})` : 'Dashboard',
              icon: LayoutGrid,
            },
            { id: 'presets', label: 'Presets', icon: Layers },
            { id: 'drive', label: 'Drive', icon: Cloud },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                isActive
                  ? 'text-[#007AFF] dark:text-[#0A84FF]'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* URL Import Modal */}
      {showUrlModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowUrlModal(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl ios-glass-elevated p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Import media from URL"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                Import Media from URL
              </h3>
              <button
                type="button"
                onClick={() => setShowUrlModal(false)}
                className="w-9 h-9 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="url"
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
              placeholder="https://example.com/audio.mp3"
              className="w-full h-11 px-3.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUrlModal(false)}
                className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-neutral-600 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleImportUrl()}
                disabled={importingUrl || !remoteUrl.trim()}
                className="min-h-[40px] px-5 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {importingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{importingUrl ? 'Fetching...' : 'Import File'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Codec & Trim Options Sheet */}
      <ConversionOptionsSheet
        key={
          optionsModalTarget
            ? `${optionsModalTarget.mode}_${optionsModalTarget.sourceId || 'global'}_${targetFormat}`
            : 'closed'
        }
        isOpen={Boolean(optionsModalTarget)}
        targetFormat={
          currentOptionsTarget ? currentOptionsTarget.targetFormat : targetFormat
        }
        options={currentOptionsTarget ? currentOptionsTarget.options : globalOptions}
        onClose={() => setOptionsModalTarget(null)}
        onApply={(nextOpts) => {
          if (optionsModalTarget?.mode === 'staged' && optionsModalTarget.sourceId) {
            setStagedItems((prev) =>
              prev.map((item) =>
                item.source.id === optionsModalTarget.sourceId
                  ? { ...item, options: nextOpts }
                  : item
              )
            );
          } else {
            setGlobalOptions(nextOpts);
            setStagedItems((prev) => prev.map((item) => ({ ...item, options: nextOpts })));
          }
          showToast('success', 'Updated export options');
        }}
        onSavePreset={(newPreset) => {
          setCustomPresets((prev) => [newPreset, ...prev]);
          setActivePreset(newPreset);
          showToast('success', `Saved custom preset "${newPreset.name}"`);
        }}
      />

      {/* Media Preview Modal */}
      <MediaPreviewModal
        job={previewJob}
        onClose={() => setPreviewJob(null)}
        onExportToDrive={handleExportToDrive}
        driveConnected={Boolean(driveToken)}
      />
    </div>
  );
}
