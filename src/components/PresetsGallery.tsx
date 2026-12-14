import { useState } from 'react';
import { Smartphone, Monitor, Sparkles, Music, Plus, Trash2, Check } from 'lucide-react';
import type { MediaPreset, PresetCategory } from '../types/media';

interface PresetsGalleryProps {
  builtInPresets: MediaPreset[];
  customPresets: MediaPreset[];
  activePresetId: string | null;
  onApplyPreset: (preset: MediaPreset) => void;
  onDeleteCustomPreset: (id: string) => void;
  onCreateNewPreset: () => void;
}

export function PresetsGallery({
  builtInPresets,
  customPresets,
  activePresetId,
  onApplyPreset,
  onDeleteCustomPreset,
  onCreateNewPreset,
}: PresetsGalleryProps) {
  const [filter, setFilter] = useState<'all' | PresetCategory | 'custom'>('all');

  const combined = [...customPresets, ...builtInPresets];
  const visible = combined.filter((p) => {
    if (filter === 'all') return true;
    if (filter === 'custom') return Boolean(p.isCustom);
    return p.category === filter;
  });

  const tabs: { id: 'all' | PresetCategory | 'custom'; label: string }[] = [
    { id: 'all', label: 'All Presets' },
    { id: 'mobile', label: 'Mobile' },
    { id: 'desktop', label: 'Desktop' },
    { id: 'social', label: 'Social & Reels' },
    { id: 'audio', label: 'Audio' },
    { id: 'custom', label: `Custom (${customPresets.length})` },
  ];

  const renderIcon = (cat: PresetCategory) => {
    switch (cat) {
      case 'mobile':
        return <Smartphone className="w-4 h-4" />;
      case 'desktop':
        return <Monitor className="w-4 h-4" />;
      case 'social':
        return <Sparkles className="w-4 h-4" />;
      case 'audio':
        return <Music className="w-4 h-4" />;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-black/5 dark:bg-white/8 overflow-x-auto max-w-full">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onCreateNewPreset}
          className="min-h-[42px] px-4 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold flex items-center gap-2 hover:opacity-95 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Create Custom Preset</span>
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-3xl ios-glass p-10 text-center">
          <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
            No custom presets saved yet
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 mb-4">
            Save your favorite resolution, codec, and bitrate combination for one-tap batch conversions.
          </p>
          <button
            type="button"
            onClick={onCreateNewPreset}
            className="min-h-[40px] px-4 rounded-xl bg-[#007AFF] text-white text-xs font-semibold cursor-pointer"
          >
            Create First Preset
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visible.map((preset) => {
            const isActive = activePresetId === preset.id;
            return (
              <div
                key={preset.id}
                className={`rounded-3xl ios-glass p-5 flex flex-col justify-between gap-4 transition-all ${
                  isActive ? 'ring-2 ring-[#007AFF] dark:ring-[#0A84FF]' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="w-10 h-10 rounded-2xl bg-black/5 dark:bg-white/8 flex items-center justify-center text-neutral-800 dark:text-neutral-100">
                      {renderIcon(preset.category)}
                    </div>
                    <span className="text-xs font-mono font-bold uppercase text-[#EF4444] dark:text-[#FF453A]">
                      {preset.targetFormat}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-bold text-neutral-900 dark:text-white">
                    {preset.name}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                    {preset.subtitle}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/6 dark:border-white/8">
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className={`flex-1 min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF]'
                        : 'bg-black/5 dark:bg-white/10 text-neutral-900 dark:text-white hover:bg-black/10 dark:hover:bg-white/15'
                    }`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5" />}
                    <span>{isActive ? 'Active Preset' : 'Use Preset'}</span>
                  </button>

                  {preset.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPreset(preset.id)}
                      aria-label={`Delete ${preset.name}`}
                      className="w-10 h-10 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
