export type MediaCategory = 'audio' | 'video';

export type PresetCategory = 'mobile' | 'desktop' | 'social' | 'audio';

export type ConversionQuality = 'lossless' | 'high' | 'balanced' | 'compact';

export type ResolutionOption =
  | 'original'
  | '2160p'
  | '1080p'
  | '720p'
  | '480p'
  | '360p'
  | 'vertical_1080x1920'
  | 'square_1080x1080';

export type VideoCodecOption = 'h264' | 'h265' | 'vp9';

export interface ConversionOptions {
  videoCodec: VideoCodecOption;
  quality: ConversionQuality;
  resolution: ResolutionOption;
  fps: 'original' | '60' | '30' | '24' | '15';
  audioBitrate: '320k' | '256k' | '192k' | '128k' | '96k';
  sampleRate: 'original' | '48000' | '44100' | '32000';
  trimStart: string;
  trimEnd: string;
  muteAudio: boolean;
  normalizeAudio: boolean;
  speed: '1' | '0.5' | '0.75' | '1.25' | '1.5' | '2';
}

export interface FormatDefinition {
  id: string;
  label: string;
  category: MediaCategory;
  extension: string;
  mimeType: string;
  fullName: string;
  description: string;
  supportsVideo: boolean;
  supportsAudio: boolean;
}

export interface MediaPreset {
  id: string;
  name: string;
  subtitle: string;
  category: PresetCategory;
  targetFormat: string;
  options: ConversionOptions;
  isCustom?: boolean;
}

export interface MediaMetadata {
  duration: number;
  width?: number;
  height?: number;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
  sampleRate?: number;
  bitrate?: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

export interface SourceFileRecord {
  id: string;
  originalName: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  sourceType: 'local' | 'drive' | 'sample' | 'url';
  driveFileId?: string;
  metadata: MediaMetadata;
  createdAt: number;
}

export type JobStatus = 'queued' | 'processing' | 'completed' | 'failed' | 'canceled';

export interface ConversionJob {
  id: string;
  sourceFileId: string;
  sourceName: string;
  sourceExtension: string;
  sourceSizeBytes: number;
  sourceMetadata: MediaMetadata;
  targetFormat: string;
  presetId?: string;
  presetName?: string;
  options: ConversionOptions;
  status: JobStatus;
  progress: number;
  speed?: string;
  etaSeconds?: number;
  outputName?: string;
  outputSizeBytes?: number;
  outputMimeType?: string;
  driveExportedId?: string;
  driveExportedLink?: string;
  error?: string;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  thumbnailLink?: string;
  iconLink?: string;
}
