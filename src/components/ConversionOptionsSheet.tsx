import { useState } from 'react';
import { X, BookmarkPlus, RotateCcw } from 'lucide-react';
import type { ConversionOptions, MediaPreset, PresetCategory } from '../types/media';
import { DEFAULT_CONVERSION_OPTIONS, getFormatById } from '../data/formatsAndPresets';

interface ConversionOptionsSheetProps {
  isOpen: boolean;
  targetFormat: string;
  options: ConversionOptions;
  onClose: () => void;
  onApply: (options: ConversionOptions) => void;
  onSavePreset?: (preset: MediaPreset) => void;
}

export function ConversionOptionsSheet({
  isOpen,
  targetFormat,
  options,
  onClose,
  onApply,
  onSavePreset,
}: ConversionOptionsSheetProps) {
  const [draft, setDraft] = useState<ConversionOptions>(options);
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetCategory, setPresetCategory] = useState<PresetCategory>('mobile');

  if (!isOpen) return null;

  const fmt = getFormatById(targetFormat);
  const isVideo = fmt.supportsVideo;

  const handleSavePreset = () => {
    if (!onSavePreset || !presetName.trim()) return;
    const summaryParts = [fmt.label];
    if (isVideo && draft.resolution !== 'original') summaryParts.push(draft.resolution);
    if (isVideo && draft.fps !== 'original') summaryParts.push(`${draft.fps}fps`);
    if (!isVideo) summaryParts.push(draft.audioBitrate);

    const newPreset: MediaPreset = {
      id: `custom_${Date.now()}`,
      name: presetName.trim(),
      subtitle: summaryParts.join(' · '),
      category: presetCategory,
      targetFormat,
      options: draft,
      isCustom: true,
    };
    onSavePreset(newPreset);
    onApply(draft);
    setPresetName('');
    setShowPresetForm(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl ios-glass-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Conversion settings"
      >
        {/* Mobile grabber */}
        <div className="sm:hidden w-10 h-1.5 bg-neutral-400/40 rounded-full mx-auto mt-3" />

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-black/8 dark:border-white/10">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-neutral-900 dark:text-white">
              {fmt.label} Export Settings
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Customize codecs, resolution, bitrate, and trimming
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDraft(DEFAULT_CONVERSION_OPTIONS)}
              className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/10 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {isVideo && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Video Codec
                  </span>
                  <select
                    value={draft.videoCodec}
                    onChange={(e) =>
                      setDraft({ ...draft, videoCodec: e.target.value as ConversionOptions['videoCodec'] })
                    }
                    disabled={targetFormat === 'webm' || targetFormat === 'gif' || targetFormat === 'avi'}
                    className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF] disabled:opacity-50"
                  >
                    <option value="h264">H.264 / AVC (Universal)</option>
                    <option value="h265">H.265 / HEVC (Apple &amp; 4K)</option>
                    <option value="vp9">VP9 (WebM)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Encoding Quality
                  </span>
                  <select
                    value={draft.quality}
                    onChange={(e) =>
                      setDraft({ ...draft, quality: e.target.value as ConversionOptions['quality'] })
                    }
                    className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                  >
                    <option value="lossless">Ultra / Visually Lossless</option>
                    <option value="high">High Quality</option>
                    <option value="balanced">Balanced Speed &amp; Size</option>
                    <option value="compact">Compact Mobile Size</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Resolution / Aspect
                  </span>
                  <select
                    value={draft.resolution}
                    onChange={(e) =>
                      setDraft({ ...draft, resolution: e.target.value as ConversionOptions['resolution'] })
                    }
                    className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                  >
                    <option value="original">Original Resolution</option>
                    <option value="2160p">4K Ultra HD (2160p)</option>
                    <option value="1080p">Full HD (1080p)</option>
                    <option value="720p">HD Ready (720p)</option>
                    <option value="480p">Standard (480p)</option>
                    <option value="360p">Compact (360p)</option>
                    <option value="vertical_1080x1920">Mobile Reels / TikTok (1080×1920)</option>
                    <option value="square_1080x1080">Square Feed (1080×1080)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                    Frame Rate (FPS)
                  </span>
                  <select
                    value={draft.fps}
                    onChange={(e) =>
                      setDraft({ ...draft, fps: e.target.value as ConversionOptions['fps'] })
                    }
                    className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                  >
                    <option value="original">Original FPS</option>
                    <option value="60">60 fps (Smooth Motion)</option>
                    <option value="30">30 fps (Standard)</option>
                    <option value="24">24 fps (Cinema)</option>
                    <option value="15">15 fps (Compact / GIF)</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* Audio Controls */}
          {fmt.supportsAudio && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <label className="block">
                <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                  Audio Bitrate
                </span>
                <select
                  value={draft.audioBitrate}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      audioBitrate: e.target.value as ConversionOptions['audioBitrate'],
                    })
                  }
                  disabled={draft.muteAudio}
                  className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF] disabled:opacity-50"
                >
                  <option value="320k">320 kbps (Studio)</option>
                  <option value="256k">256 kbps (Apple High)</option>
                  <option value="192k">192 kbps (Standard)</option>
                  <option value="128k">128 kbps (Podcast / Web)</option>
                  <option value="96k">96 kbps (Compact Voice)</option>
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                  Sample Rate
                </span>
                <select
                  value={draft.sampleRate}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      sampleRate: e.target.value as ConversionOptions['sampleRate'],
                    })
                  }
                  disabled={draft.muteAudio}
                  className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF] disabled:opacity-50"
                >
                  <option value="original">Original Sample Rate</option>
                  <option value="48000">48 kHz (Video / Pro)</option>
                  <option value="44100">44.1 kHz (CD / Music)</option>
                  <option value="32000">32 kHz (Voice)</option>
                </select>
              </label>
            </div>
          )}

          {/* Trim & Playback Speed */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <label className="block">
              <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                Trim Start (mm:ss)
              </span>
              <input
                type="text"
                value={draft.trimStart}
                onChange={(e) => setDraft({ ...draft, trimStart: e.target.value })}
                placeholder="00:00"
                className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm font-mono text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                Trim End (mm:ss)
              </span>
              <input
                type="text"
                value={draft.trimEnd}
                onChange={(e) => setDraft({ ...draft, trimEnd: e.target.value })}
                placeholder="End"
                className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm font-mono text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1.5">
                Playback Speed
              </span>
              <select
                value={draft.speed}
                onChange={(e) =>
                  setDraft({ ...draft, speed: e.target.value as ConversionOptions['speed'] })
                }
                className="w-full h-11 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm font-mono text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
              >
                <option value="1">1.0x (Normal)</option>
                <option value="0.5">0.5x (Slow)</option>
                <option value="0.75">0.75x</option>
                <option value="1.25">1.25x</option>
                <option value="1.5">1.5x (Fast)</option>
                <option value="2">2.0x (Double)</option>
              </select>
            </label>
          </div>

          {/* Toggles */}
          {fmt.supportsAudio && (
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <label className="flex-1 flex items-center justify-between px-4 py-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 cursor-pointer">
                <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                  Normalize Loudness (-16 LUFS)
                </span>
                <input
                  type="checkbox"
                  checked={draft.normalizeAudio}
                  onChange={(e) => setDraft({ ...draft, normalizeAudio: e.target.checked })}
                  className="w-4 h-4 accent-[#007AFF]"
                />
              </label>

              {isVideo && (
                <label className="flex-1 flex items-center justify-between px-4 py-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 cursor-pointer">
                  <span className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                    Remove Audio Track
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.muteAudio}
                    onChange={(e) => setDraft({ ...draft, muteAudio: e.target.checked })}
                    className="w-4 h-4 accent-[#007AFF]"
                  />
                </label>
              )}
            </div>
          )}

          {/* Save as Custom Preset */}
          {onSavePreset && showPresetForm && (
            <div className="p-4 rounded-2xl bg-[#007AFF]/8 dark:bg-[#0A84FF]/10 border border-[#007AFF]/25 space-y-3">
              <p className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                Save Current Settings as Custom Preset
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2.5">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name (e.g. YouTube 1080p60)"
                  className="h-10 px-3 rounded-xl bg-white/80 dark:bg-black/40 border border-black/10 dark:border-white/15 text-sm text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]"
                />
                <select
                  value={presetCategory}
                  onChange={(e) => setPresetCategory(e.target.value as PresetCategory)}
                  className="h-10 px-3 rounded-xl bg-white/80 dark:bg-black/40 border border-black/10 dark:border-white/15 text-sm text-neutral-900 dark:text-white focus:outline-none"
                >
                  <option value="mobile">Mobile</option>
                  <option value="desktop">Desktop</option>
                  <option value="social">Social</option>
                  <option value="audio">Audio</option>
                </select>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowPresetForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSavePreset}
                  disabled={!presetName.trim()}
                  className="px-4 py-1.5 rounded-xl bg-[#007AFF] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Save Preset
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          {onSavePreset ? (
            <button
              type="button"
              onClick={() => setShowPresetForm((prev) => !prev)}
              className="min-h-[42px] px-4 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>Save as Preset</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl text-sm font-medium text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="min-h-[42px] px-5 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-sm font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              Apply Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
