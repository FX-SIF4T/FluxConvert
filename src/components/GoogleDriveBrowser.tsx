import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  RefreshCw,
  FileVideo,
  FileAudio,
  Download,
  LogOut,
  ExternalLink,
  Loader2,
  Cloud,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { DriveFileItem, ConversionJob } from '../types/media';
import { listDriveMediaFiles } from '../lib/googleDrive';
import { formatBytes } from '../lib/formatters';

interface GoogleDriveBrowserProps {
  user: User | null;
  accessToken: string | null;
  isSigningIn: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onImportDriveFile: (file: DriveFileItem) => Promise<void>;
  exportedJobs: ConversionJob[];
}

export function GoogleDriveBrowser({
  user,
  accessToken,
  isSigningIn,
  onSignIn,
  onSignOut,
  onImportDriveFile,
  exportedJobs,
}: GoogleDriveBrowserProps) {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [importingId, setImportingId] = useState<string | null>(null);

  const loadFiles = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const results = await listDriveMediaFiles(accessToken, search);
      setFiles(results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch Google Drive files.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, search]);

  useEffect(() => {
    if (accessToken) {
      void loadFiles();
    } else {
      setFiles([]);
    }
  }, [accessToken, loadFiles]);

  const handleImport = async (file: DriveFileItem) => {
    setImportingId(file.id);
    try {
      await onImportDriveFile(file);
    } finally {
      setImportingId(null);
    }
  };

  if (!accessToken) {
    return (
      <div className="rounded-3xl ios-glass p-6 sm:p-10 text-center max-w-2xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center mx-auto mb-4">
          <Cloud className="w-7 h-7" />
        </div>
        <h2 className="font-display text-xl font-bold text-neutral-900 dark:text-white mb-2">
          Google Drive Cloud Storage
        </h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto mb-6">
          Connect your Google Drive account to import video and audio files straight into the batch converter and export finished files back to your Drive.
        </p>

        <button
          type="button"
          onClick={onSignIn}
          disabled={isSigningIn}
          className="gsi-material-button mx-auto"
        >
          <div className="gsi-material-button-content-wrapper">
            <div className="gsi-material-button-icon">
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                style={{ display: 'block' }}
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
            </div>
            <span className="gsi-material-button-contents">
              {isSigningIn ? 'Connecting Google Drive...' : 'Sign in with Google'}
            </span>
          </div>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Connected Header */}
      <div className="rounded-3xl ios-glass p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Google User'}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#007AFF]/15 text-[#007AFF] flex items-center justify-center font-bold">
              {(user?.displayName || user?.email || 'G')[0].toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">
              {user?.displayName || 'Google Drive Connected'}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {user?.email} · Cloud import &amp; export active
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="min-h-[40px] px-4 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Disconnect</span>
        </button>
      </div>

      {/* Drive Browser */}
      <div className="rounded-3xl ios-glass overflow-hidden">
        <div className="px-5 py-4 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
            Your Google Drive Media Files
          </h3>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadFiles();
                }}
                placeholder="Filter Drive files..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadFiles()}
              disabled={loading}
              aria-label="Refresh Drive files"
              className="w-10 h-10 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:bg-black/10 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {error && (
          <div className="px-5 py-3 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-medium">
            {error}
          </div>
        )}

        {loading && files.length === 0 ? (
          <div className="p-5 space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-14 rounded-2xl bg-black/[0.04] dark:bg-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
              No video or audio files found in your Google Drive
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Upload media to Drive or convert a local file and save it back to Drive.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-black/6 dark:divide-white/8">
            {files.map((file) => {
              const isVideo = file.mimeType.startsWith('video/');
              const isBusy = importingId === file.id;
              return (
                <div
                  key={file.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-black/5 dark:bg-white/8 flex items-center justify-center shrink-0 text-neutral-700 dark:text-neutral-200">
                      {isVideo ? <FileVideo className="w-5 h-5" /> : <FileAudio className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-neutral-900 dark:text-white truncate">
                        {file.name}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                        {file.size ? formatBytes(Number(file.size)) : 'Media'} ·{' '}
                        {file.mimeType.split('/')[1]?.toUpperCase() || 'FILE'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleImport(file)}
                    disabled={isBusy}
                    className="min-h-[40px] px-4 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold flex items-center gap-2 hover:opacity-95 cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {isBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>{isBusy ? 'Importing...' : 'Import'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Exported Files History */}
      {exportedJobs.length > 0 && (
        <div className="rounded-3xl ios-glass overflow-hidden">
          <div className="px-5 py-4 border-b border-black/8 dark:border-white/10">
            <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
              Recent Exports Saved to Drive
            </h3>
          </div>
          <div className="divide-y divide-black/6 dark:divide-white/8">
            {exportedJobs.map((job) => (
              <div key={job.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-neutral-900 dark:text-white truncate">
                    {job.outputName}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                    {formatBytes(job.outputSizeBytes)} · {job.targetFormat.toUpperCase()}
                  </p>
                </div>
                {job.driveExportedLink && (
                  <a
                    href={job.driveExportedLink}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[38px] px-3.5 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
