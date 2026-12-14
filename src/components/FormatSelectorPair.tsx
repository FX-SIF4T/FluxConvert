import { useState, useMemo, useRef, useEffect } from 'react';
import {
  ChevronDown,
  FileAudio,
  FileVideo,
  RefreshCw,
  Search,
  ChevronRight,
  Smartphone,
  Monitor,
  Sparkles,
  Check,
  X,
} from 'lucide-react';
import {
  AUDIO_FORMATS,
  VIDEO_FORMATS,
  BUILT_IN_PRESETS,
  getFormatById,
} from '../data/formatsAndPresets';
import type { MediaPreset, PresetCategory } from '../types/media';

type PickerMode = 'source' | 'target' | null;
type BrowserTab = 'audio' | 'video' | 'mobile' | 'desktop' | 'social';

interface FormatSelectorPairProps {
  sourceFormat: string;
  targetFormat: string;
  activePreset: MediaPreset | null;
  customPresets: MediaPreset[];
  onChangeSourceFormat: (fmt: string) => void;
  onChangeTargetFormat: (fmt: string) => void;
  onSelectPreset: (preset: MediaPreset) => void;
}

export function FormatSelectorPair({
  sourceFormat,
  targetFormat,
  activePreset,
  customPresets,
  onChangeSourceFormat,
  onChangeTargetFormat,
  onSelectPreset,
}: FormatSelectorPairProps) {
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [activeTab, setActiveTab] = useState<BrowserTab>('audio');
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const targetFmtInfo = getFormatById(targetFormat);
  const sourceIsAny = sourceFormat === 'any';
  const sourceFmtInfo = sourceIsAny ? null : getFormatById(sourceFormat);

  useEffect(() => {
    if (pickerMode === 'target') {
      setActiveTab(targetFmtInfo.category);
    } else if (pickerMode === 'source' && sourceFmtInfo) {
      setActiveTab(sourceFmtInfo.category);
    }
  }, [pickerMode]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPickerMode(null);
      }
    };
    if (pickerMode) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [pickerMode]);

  const allPresets = useMemo(
    () => [...customPresets, ...BUILT_IN_PRESETS],
    [customPresets]
  );

  const filteredFormats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeTab === 'audio' ? AUDIO_FORMATS : VIDEO_FORMATS;
    if (!q) return list;
    return [...AUDIO_FORMATS, ...VIDEO_FORMATS].filter(
      (f) =>
        f.label.toLowerCase().includes(q) ||
        f.fullName.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [activeTab, searchQuery]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = activeTab as PresetCategory;
    return allPresets.filter((p) => {
      const matchesCat = q ? true : p.category === cat;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.targetFormat.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [allPresets, activeTab, searchQuery]);

  const handleSwapFormats = () => {
    if (sourceIsAny) {
      onChangeSourceFormat(targetFormat);
      onChangeTargetFormat(targetFmtInfo.category === 'video' ? 'mp3' : 'mp4');
    } else {
      onChangeSourceFormat(targetFormat);
      onChangeTargetFormat(sourceFormat);
    }
  };

  const categories: { id: BrowserTab; label: string; targetOnly?: boolean }[] = [
    { id: 'audio', label: 'Audio' },
    { id: 'video', label: 'Video' },
    { id: 'mobile', label: 'Mobile Presets', targetOnly: true },
    { id: 'desktop', label: 'Desktop Presets', targetOnly: true },
    { id: 'social', label: 'Social & Reels', targetOnly: true },
  ];

  const isPresetTab = activeTab === 'mobile' || activeTab === 'desktop' || activeTab === 'social';

  return (
    <div ref={containerRef} className="relative w-full max-w-2xl mx-auto">
      {/* Dual From -> To Glass Cards (Screenshot-inspired + iOS frosted glass) */}
      <div className="flex items-center justify-center gap-3 sm:gap-5">
        {/* FROM Card */}
        <button
          type="button"
          onClick={() => setPickerMode(pickerMode === 'source' ? null : 'source')}
          className={`group relative flex-1 max-w-[200px] h-[126px] sm:h-[136px] rounded-3xl ios-glass ios-spring flex flex-col items-center justify-center px-4 cursor-pointer transition-all hover:scale-[1.015] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-[#007AFF] ${
            pickerMode === 'source'
              ? 'ring-2 ring-[#007AFF] dark:ring-[#0A84FF] shadow-lg shadow-[#007AFF]/10'
              : 'hover:border-black/15 dark:hover:border-white/20'
          }`}
        >
          <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
            From
          </span>
          <div className="w-10 h-10 rounded-2xl bg-neutral-900/5 dark:bg-white/10 flex items-center justify-center text-neutral-800 dark:text-neutral-100 mb-1.5">
            {sourceFmtInfo?.category === 'video' ? (
              <FileVideo className="w-5 h-5" />
            ) : (
              <FileAudio className="w-5 h-5" />
            )}
          </div>
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-neutral-900 dark:text-white uppercase">
            {sourceIsAny ? 'ANY' : sourceFmtInfo?.label}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-neutral-400 absolute bottom-2.5 right-3.5 transition-transform duration-200 ${
              pickerMode === 'source' ? 'rotate-180 text-[#007AFF]' : ''
            }`}
          />
        </button>

        {/* Center Swap & TO Indicator */}
        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSwapFormats}
            title="Swap source and target formats"
            aria-label="Swap source and target formats"
            className="w-12 h-12 rounded-full ios-glass ios-spring flex items-center justify-center text-[#EF4444] dark:text-[#FF453A] hover:scale-105 active:scale-95 active:rotate-180 cursor-pointer shadow-sm focus-visible:outline-2 focus-visible:outline-[#FF453A]"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
          <span className="text-[11px] font-semibold tracking-widest text-neutral-500 dark:text-neutral-400">
            TO
          </span>
        </div>

        {/* TO Card */}
        <button
          type="button"
          onClick={() => setPickerMode(pickerMode === 'target' ? null : 'target')}
          className={`group relative flex-1 max-w-[200px] h-[126px] sm:h-[136px] rounded-3xl ios-glass ios-spring flex flex-col items-center justify-center px-4 cursor-pointer transition-all hover:scale-[1.015] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-[#FF453A] ${
            pickerMode === 'target'
              ? 'ring-2 ring-[#EF4444] dark:ring-[#FF453A] shadow-lg shadow-[#FF453A]/15'
              : 'hover:border-[#EF4444]/40 dark:hover:border-[#FF453A]/40'
          }`}
        >
          <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
            Convert to
          </span>
          <div className="w-10 h-10 rounded-2xl bg-[#EF4444]/12 dark:bg-[#FF453A]/15 flex items-center justify-center text-[#EF4444] dark:text-[#FF453A] mb-1.5">
            {targetFmtInfo.category === 'video' ? (
              <FileVideo className="w-5 h-5" />
            ) : (
              <FileAudio className="w-5 h-5" />
            )}
          </div>
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-neutral-900 dark:text-white uppercase">
            {targetFmtInfo.label}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-neutral-400 absolute bottom-2.5 right-3.5 transition-transform duration-200 ${
              pickerMode === 'target' ? 'rotate-180 text-[#FF453A]' : ''
            }`}
          />
        </button>
      </div>

      {/* Active Preset / Format Info Line */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
        <span className="font-medium text-neutral-800 dark:text-neutral-200">
          {targetFmtInfo.label} — {targetFmtInfo.fullName}
        </span>
        {activePreset && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-[#007AFF] dark:text-[#0A84FF] font-medium">
              Preset: {activePreset.name}
            </span>
          </>
        )}
      </div>

      {/* Popover Searchable Split-Pane Format & Preset Browser (matching screenshot layout) */}
      {pickerMode && (
        <div
          className="mt-3 rounded-3xl ios-glass-elevated overflow-hidden z-40 relative animate-in fade-in slide-in-from-top-2 duration-150"
          role="dialog"
          aria-label="Format and preset selector"
        >
          {/* Top Search Bar */}
          <div className="flex items-center gap-3 px-4 py-3 border-b border-black/8 dark:border-white/10">
            <Search className="w-4 h-4 text-neutral-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Format or Preset (e.g. MP3, MP4, iPhone, 4K)..."
              autoFocus
              className="w-full bg-transparent text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setPickerMode(null)}
              className="text-xs font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-white px-2 py-1 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Done
            </button>
          </div>

          {/* Split Body: Left Category Rail + Right Format/Preset Matrix */}
          <div className="grid grid-cols-1 sm:grid-cols-[175px_1fr] min-h-[280px] max-h-[380px]">
            {/* Left Categories */}
            <div className="border-b sm:border-b-0 sm:border-r border-black/8 dark:border-white/10 p-2 flex sm:flex-col gap-1 overflow-x-auto sm:overflow-y-auto">
              {pickerMode === 'source' && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeSourceFormat('any');
                    setPickerMode(null);
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    sourceIsAny
                      ? 'bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF]'
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span>Auto Detect (Any)</span>
                  {sourceIsAny && <Check className="w-3.5 h-3.5 ml-2" />}
                </button>
              )}

              {categories
                .filter((c) => !(pickerMode === 'source' && c.targetOnly))
                .map((cat) => {
                  const isActive = activeTab === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveTab(cat.id)}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-black/6 dark:bg-white/10 text-neutral-900 dark:text-white'
                          : 'text-neutral-600 dark:text-neutral-400 hover:bg-black/4 dark:hover:bg-white/5'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <ChevronRight
                        className={`w-3.5 h-3.5 hidden sm:block transition-opacity ${
                          isActive ? 'opacity-100' : 'opacity-40'
                        }`}
                      />
                    </button>
                  );
                })}
            </div>

            {/* Right Matrix */}
            <div className="p-3.5 overflow-y-auto">
              {!isPresetTab || searchQuery.trim() ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {filteredFormats.map((fmt) => {
                      const selected =
                        pickerMode === 'source'
                          ? sourceFormat === fmt.id
                          : targetFormat === fmt.id;

                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => {
                            if (pickerMode === 'source') {
                              onChangeSourceFormat(fmt.id);
                            } else {
                              onChangeTargetFormat(fmt.id);
                            }
                            setPickerMode(null);
                            setSearchQuery('');
                          }}
                          className={`h-11 rounded-xl text-xs sm:text-sm font-semibold tracking-wide transition-all cursor-pointer active:scale-[0.97] ${
                            selected
                              ? 'bg-[#EF4444] dark:bg-[#FF453A] text-white shadow-sm shadow-[#EF4444]/30'
                              : 'bg-black/[0.04] dark:bg-white/[0.06] border border-black/8 dark:border-white/10 text-neutral-800 dark:text-neutral-200 hover:bg-black/[0.08] dark:hover:bg-white/[0.12]'
                          }`}
                        >
                          {fmt.label}
                        </button>
                      );
                    })}
                  </div>

                  {searchQuery.trim() && filteredPresets.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-black/8 dark:border-white/10">
                      <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                        Matching Presets
                      </p>
                      <div className="space-y-1.5">
                        {filteredPresets.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              onSelectPreset(preset);
                              setPickerMode(null);
                              setSearchQuery('');
                            }}
                            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.07] dark:hover:bg-white/[0.1] text-left cursor-pointer transition-colors"
                          >
                            <div className="min-w-0 pr-3">
                              <p className="text-sm font-medium text-neutral-900 dark:text-white truncate">
                                {preset.name}
                              </p>
                              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                                {preset.subtitle}
                              </p>
                            </div>
                            <span className="text-xs font-mono font-semibold text-[#EF4444] dark:text-[#FF453A] uppercase shrink-0">
                              {preset.targetFormat}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-2">
                  {filteredPresets.map((preset) => {
                    const isSelected = activePreset?.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onSelectPreset(preset);
                          setPickerMode(null);
                        }}
                        className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#007AFF]/12 dark:bg-[#0A84FF]/15 ring-1 ring-[#007AFF]/40'
                            : 'bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/[0.07] dark:hover:bg-white/[0.1]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-black/5 dark:bg-white/10 flex items-center justify-center shrink-0 text-neutral-700 dark:text-neutral-200">
                            {preset.category === 'mobile' ? (
                              <Smartphone className="w-4 h-4" />
                            ) : preset.category === 'desktop' ? (
                              <Monitor className="w-4 h-4" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-neutral-900 dark:text-white truncate">
                              {preset.name}
                            </p>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                              {preset.subtitle}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-[#EF4444]/12 text-[#EF4444] dark:text-[#FF453A] uppercase shrink-0 ml-2">
                          {preset.targetFormat}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
