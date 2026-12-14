import express from 'express';
import multer from 'multer';
import { ZipArchive } from 'archiver';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { ChildProcess } from 'node:child_process';
import type {
  ConversionJob,
  ConversionOptions,
  MediaMetadata,
  SourceFileRecord,
} from './src/types/media.ts';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT || 3000);
const WORK_DIR = path.resolve('/tmp/fluxconvert');
const UPLOAD_DIR = path.join(WORK_DIR, 'uploads');
const OUTPUT_DIR = path.join(WORK_DIR, 'outputs');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

interface InternalSource extends SourceFileRecord {
  filePath: string;
}

interface InternalJob extends ConversionJob {
  outputPath?: string;
  process?: ChildProcess;
}

const sources = new Map<string, InternalSource>();
const jobs = new Map<string, InternalJob>();
const sseClients = new Set<express.Response>();

const MAX_CONCURRENT_JOBS = 3;
let activeCount = 0;

const DEFAULT_OPTIONS: ConversionOptions = {
  videoCodec: 'h264',
  quality: 'balanced',
  resolution: 'original',
  fps: 'original',
  audioBitrate: '192k',
  sampleRate: 'original',
  trimStart: '',
  trimEnd: '',
  muteAudio: false,
  normalizeAudio: false,
  speed: '1',
};

const FORMAT_MIME_MAP: Record<string, { ext: string; mime: string; isVideo: boolean }> = {
  mp3: { ext: 'mp3', mime: 'audio/mpeg', isVideo: false },
  m4a: { ext: 'm4a', mime: 'audio/mp4', isVideo: false },
  aac: { ext: 'aac', mime: 'audio/aac', isVideo: false },
  wav: { ext: 'wav', mime: 'audio/wav', isVideo: false },
  flac: { ext: 'flac', mime: 'audio/flac', isVideo: false },
  opus: { ext: 'opus', mime: 'audio/opus', isVideo: false },
  ogg: { ext: 'ogg', mime: 'audio/ogg', isVideo: false },
  wma: { ext: 'wma', mime: 'audio/x-ms-wma', isVideo: false },
  ac3: { ext: 'ac3', mime: 'audio/ac3', isVideo: false },
  aiff: { ext: 'aiff', mime: 'audio/aiff', isVideo: false },
  alac: { ext: 'm4a', mime: 'audio/mp4', isVideo: false },
  mp4: { ext: 'mp4', mime: 'video/mp4', isVideo: true },
  mov: { ext: 'mov', mime: 'video/quicktime', isVideo: true },
  m4v: { ext: 'm4v', mime: 'video/x-m4v', isVideo: true },
  webm: { ext: 'webm', mime: 'video/webm', isVideo: true },
  mkv: { ext: 'mkv', mime: 'video/x-matroska', isVideo: true },
  avi: { ext: 'avi', mime: 'video/x-msvideo', isVideo: true },
  gif: { ext: 'gif', mime: 'image/gif', isVideo: true },
};

function serializeJob(job: InternalJob): ConversionJob {
  const { outputPath: _op, process: _pr, ...pub } = job;
  return pub;
}

function serializeSource(src: InternalSource): SourceFileRecord {
  const { filePath: _fp, ...pub } = src;
  return pub;
}

function broadcastJobs() {
  const payload = JSON.stringify({
    type: 'jobs_update',
    jobs: Array.from(jobs.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(serializeJob),
  });
  for (const res of sseClients) {
    try {
      res.write(`data: ${payload}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  }
}

async function probeMedia(filePath: string): Promise<MediaMetadata> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      filePath,
    ]);
    const data = JSON.parse(stdout || '{}');
    const streams = Array.isArray(data.streams) ? data.streams : [];
    const videoStream = streams.find((s: Record<string, unknown>) => s.codec_type === 'video');
    const audioStream = streams.find((s: Record<string, unknown>) => s.codec_type === 'audio');
    const duration = Number(data.format?.duration || videoStream?.duration || audioStream?.duration || 0);
    const bitrate = Number(data.format?.bit_rate || 0);

    let fps: number | undefined;
    if (videoStream?.r_frame_rate && typeof videoStream.r_frame_rate === 'string') {
      const [num, den] = videoStream.r_frame_rate.split('/').map(Number);
      if (num && den) {
        fps = Math.round((num / den) * 100) / 100;
      }
    }

    return {
      duration: Number.isFinite(duration) ? duration : 0,
      width: videoStream?.width ? Number(videoStream.width) : undefined,
      height: videoStream?.height ? Number(videoStream.height) : undefined,
      fps,
      videoCodec: videoStream?.codec_name ? String(videoStream.codec_name) : undefined,
      audioCodec: audioStream?.codec_name ? String(audioStream.codec_name) : undefined,
      sampleRate: audioStream?.sample_rate ? Number(audioStream.sample_rate) : undefined,
      bitrate: Number.isFinite(bitrate) && bitrate > 0 ? Math.round(bitrate / 1000) : undefined,
      hasVideo: Boolean(videoStream),
      hasAudio: Boolean(audioStream),
    };
  } catch {
    return {
      duration: 0,
      hasVideo: false,
      hasAudio: true,
    };
  }
}

function parseTimeToSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed);
  }
  const parts = trimmed.split(':').map(Number);
  if (parts.some((p) => Number.isNaN(p) || p < 0)) return null;
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return null;
}

function buildAtempoFilters(speed: number): string[] {
  const filters: string[] = [];
  let remaining = speed;
  while (remaining > 2.0) {
    filters.push('atempo=2.0');
    remaining /= 2.0;
  }
  while (remaining < 0.5) {
    filters.push('atempo=0.5');
    remaining /= 0.5;
  }
  filters.push(`atempo=${remaining.toFixed(3)}`);
  return filters;
}

function buildFfmpegArgs(
  inputPath: string,
  outputPath: string,
  targetFormat: string,
  options: ConversionOptions,
  sourceMeta: MediaMetadata
): string[] {
  const fmtInfo = FORMAT_MIME_MAP[targetFormat] || FORMAT_MIME_MAP.mp4;
  const args: string[] = ['-y', '-progress', 'pipe:1', '-nostats'];

  if (fmtInfo.isVideo && !sourceMeta.hasVideo && targetFormat !== 'gif') {
    args.push('-f', 'lavfi', '-i', 'color=c=#0B0C10:s=1280x720:r=30');
  }

  const trimStartSec = parseTimeToSeconds(options.trimStart);
  const trimEndSec = parseTimeToSeconds(options.trimEnd);

  if (trimStartSec !== null && trimStartSec > 0) {
    args.push('-ss', String(trimStartSec));
  }
  args.push('-i', inputPath);
  if (trimEndSec !== null && (trimStartSec === null || trimEndSec > trimStartSec)) {
    const duration = trimStartSec !== null ? trimEndSec - trimStartSec : trimEndSec;
    args.push('-t', String(duration));
  }

  args.push('-threads', '0');

  const speedVal = Number(options.speed || '1');
  const hasSpeedChange = Number.isFinite(speedVal) && speedVal !== 1;

  if (!fmtInfo.isVideo) {
    // Audio-only output
    args.push('-vn');

    const audioFilters: string[] = [];
    if (hasSpeedChange) {
      audioFilters.push(...buildAtempoFilters(speedVal));
    }
    if (options.normalizeAudio) {
      audioFilters.push('loudnorm=I=-16:TP=-1.5:LRA=11');
    }
    if (audioFilters.length > 0) {
      args.push('-af', audioFilters.join(','));
    }

    if (options.sampleRate !== 'original') {
      args.push('-ar', options.sampleRate);
    }

    switch (targetFormat) {
      case 'mp3':
        args.push('-c:a', 'libmp3lame', '-b:a', options.audioBitrate);
        break;
      case 'm4a':
        args.push('-c:a', 'aac', '-b:a', options.audioBitrate, '-movflags', '+faststart');
        break;
      case 'aac':
        args.push('-c:a', 'aac', '-b:a', options.audioBitrate, '-f', 'adts');
        break;
      case 'wav':
        args.push('-c:a', 'pcm_s16le');
        break;
      case 'flac':
        args.push('-c:a', 'flac', '-compression_level', '5');
        break;
      case 'opus':
        args.push('-c:a', 'libopus', '-b:a', options.audioBitrate);
        break;
      case 'ogg':
        args.push('-c:a', 'libvorbis', '-b:a', options.audioBitrate);
        break;
      case 'wma':
        args.push('-c:a', 'wmav2', '-b:a', options.audioBitrate);
        break;
      case 'ac3':
        args.push('-c:a', 'ac3', '-b:a', options.audioBitrate);
        break;
      case 'aiff':
        args.push('-c:a', 'pcm_s16be');
        break;
      case 'alac':
        args.push('-c:a', 'alac', '-movflags', '+faststart');
        break;
      default:
        args.push('-c:a', 'aac', '-b:a', options.audioBitrate);
    }
  } else if (targetFormat === 'gif') {
    const fps = options.fps !== 'original' ? Number(options.fps) : 15;
    const widthMap: Record<string, number> = {
      '2160p': 720,
      '1080p': 640,
      '720p': 540,
      '480p': 480,
      '360p': 360,
      vertical_1080x1920: 420,
      square_1080x1080: 480,
      original: 480,
    };
    const targetW = widthMap[options.resolution] || 480;
    const speedPart = hasSpeedChange ? `setpts=${(1 / speedVal).toFixed(4)}*PTS,` : '';
    args.push(
      '-an',
      '-vf',
      `${speedPart}fps=${fps},scale=${targetW}:-2:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
      '-loop',
      '0'
    );
  } else {
    // Video output
    const videoFilters: string[] = [];

    if (!sourceMeta.hasVideo) {
      args.push('-shortest');
    }

    if (hasSpeedChange) {
      videoFilters.push(`setpts=${(1 / speedVal).toFixed(4)}*PTS`);
    }

    switch (options.resolution) {
      case '2160p':
        videoFilters.push('scale=-2:2160');
        break;
      case '1080p':
        videoFilters.push('scale=-2:1080');
        break;
      case '720p':
        videoFilters.push('scale=-2:720');
        break;
      case '480p':
        videoFilters.push('scale=-2:480');
        break;
      case '360p':
        videoFilters.push('scale=-2:360');
        break;
      case 'vertical_1080x1920':
        videoFilters.push(
          'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=#0B0C10'
        );
        break;
      case 'square_1080x1080':
        videoFilters.push(
          'scale=1080:1080:force_original_aspect_ratio=decrease,pad=1080:1080:(ow-iw)/2:(oh-ih)/2:color=#0B0C10'
        );
        break;
      default:
        // Ensure even dimensions for H.264/H.265
        videoFilters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
    }

    if (options.fps !== 'original') {
      videoFilters.push(`fps=${options.fps}`);
    }

    if (videoFilters.length > 0) {
      args.push('-vf', videoFilters.join(','));
    }

    const crfMap: Record<string, number> = {
      lossless: 16,
      high: 20,
      balanced: 24,
      compact: 29,
    };
    const crf = crfMap[options.quality] ?? 24;

    if (targetFormat === 'webm') {
      args.push(
        '-c:v',
        'libvpx-vp9',
        '-crf',
        String(crf + 6),
        '-b:v',
        '0',
        '-deadline',
        'realtime',
        '-cpu-used',
        '5'
      );
    } else if (targetFormat === 'avi') {
      args.push('-c:v', 'mpeg4', '-q:v', options.quality === 'high' ? '3' : '5');
    } else {
      const vCodec = options.videoCodec === 'h265' ? 'libx265' : 'libx264';
      args.push('-c:v', vCodec, '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p');
      if (vCodec === 'libx265') {
        args.push('-tag:v', 'hvc1');
      }
      if (targetFormat === 'mp4' || targetFormat === 'm4v' || targetFormat === 'mov') {
        args.push('-movflags', '+faststart');
      }
    }

    if (options.muteAudio || !sourceMeta.hasAudio) {
      args.push('-an');
    } else {
      const audioFilters: string[] = [];
      if (hasSpeedChange) {
        audioFilters.push(...buildAtempoFilters(speedVal));
      }
      if (options.normalizeAudio) {
        audioFilters.push('loudnorm=I=-16:TP=-1.5:LRA=11');
      }
      if (audioFilters.length > 0) {
        args.push('-af', audioFilters.join(','));
      }
      if (options.sampleRate !== 'original') {
        args.push('-ar', options.sampleRate);
      }

      if (targetFormat === 'webm') {
        args.push('-c:a', 'libopus', '-b:a', options.audioBitrate);
      } else if (targetFormat === 'avi') {
        args.push('-c:a', 'libmp3lame', '-b:a', options.audioBitrate);
      } else {
        args.push('-c:a', 'aac', '-b:a', options.audioBitrate);
      }
    }
  }

  args.push(outputPath);
  return args;
}

function processQueue() {
  if (activeCount >= MAX_CONCURRENT_JOBS) return;

  const nextJob = Array.from(jobs.values())
    .sort((a, b) => a.createdAt - b.createdAt)
    .find((j) => j.status === 'queued');

  if (!nextJob) return;

  const src = sources.get(nextJob.sourceFileId);
  if (!src || !fs.existsSync(src.filePath)) {
    nextJob.status = 'failed';
    nextJob.error = 'Source file is no longer available.';
    broadcastJobs();
    processQueue();
    return;
  }

  if (nextJob.targetFormat === 'gif' && !src.metadata.hasVideo) {
    nextJob.status = 'failed';
    nextJob.error = 'Audio-only files cannot be converted to GIF. Choose MP3, WAV, MP4, or another format.';
    broadcastJobs();
    processQueue();
    return;
  }

  activeCount += 1;
  nextJob.status = 'processing';
  nextJob.startedAt = Date.now();
  nextJob.progress = 1;

  const fmtInfo = FORMAT_MIME_MAP[nextJob.targetFormat] || FORMAT_MIME_MAP.mp4;
  const baseName = path.parse(src.originalName).name.replace(/[^a-zA-Z0-9._ -]/g, '_');
  const outputFileName = `${baseName}_converted.${fmtInfo.ext}`;
  const outputPath = path.join(OUTPUT_DIR, `${nextJob.id}.${fmtInfo.ext}`);

  nextJob.outputName = outputFileName;
  nextJob.outputMimeType = fmtInfo.mime;
  nextJob.outputPath = outputPath;

  const args = buildFfmpegArgs(src.filePath, outputPath, nextJob.targetFormat, nextJob.options, src.metadata);

  const trimStartSec = parseTimeToSeconds(nextJob.options.trimStart) ?? 0;
  const trimEndSec = parseTimeToSeconds(nextJob.options.trimEnd);
  const speedVal = Number(nextJob.options.speed || '1');
  let expectedDuration = src.metadata.duration || 10;
  if (trimEndSec !== null && trimEndSec > trimStartSec) {
    expectedDuration = trimEndSec - trimStartSec;
  } else if (trimStartSec > 0 && expectedDuration > trimStartSec) {
    expectedDuration -= trimStartSec;
  }
  if (Number.isFinite(speedVal) && speedVal > 0 && speedVal !== 1) {
    expectedDuration /= speedVal;
  }
  expectedDuration = Math.max(0.5, expectedDuration);

  const child = spawn('ffmpeg', args);
  nextJob.process = child;
  broadcastJobs();

  let stderrLog = '';
  let lastBroadcast = 0;

  child.stdout.on('data', (chunk: Buffer) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      const [key, val] = line.split('=');
      if (!key || val === undefined) continue;
      if (key === 'out_time_us') {
        const outSec = Number(val) / 1_000_000;
        if (Number.isFinite(outSec) && outSec >= 0) {
          const pct = Math.min(98, Math.max(2, Math.round((outSec / expectedDuration) * 100)));
          nextJob.progress = pct;
          const speedNum = parseFloat(nextJob.speed || '1');
          if (speedNum > 0 && expectedDuration > outSec) {
            nextJob.etaSeconds = Math.max(1, Math.round((expectedDuration - outSec) / speedNum));
          }
        }
      } else if (key === 'speed') {
        const cleanSpeed = val.trim();
        if (cleanSpeed && cleanSpeed !== 'N/A') {
          nextJob.speed = cleanSpeed;
        }
      } else if (key === 'progress' && val.trim() === 'end') {
        nextJob.progress = 100;
      }
    }

    const now = Date.now();
    if (now - lastBroadcast > 180) {
      lastBroadcast = now;
      broadcastJobs();
    }
  });

  child.stderr.on('data', (chunk: Buffer) => {
    stderrLog += chunk.toString();
    if (stderrLog.length > 4000) {
      stderrLog = stderrLog.slice(-4000);
    }
  });

  child.on('close', (code) => {
    activeCount = Math.max(0, activeCount - 1);
    nextJob.process = undefined;

    if (nextJob.status === 'canceled') {
      try {
        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
      } catch {
        // ignore cleanup failure
      }
      broadcastJobs();
      processQueue();
      return;
    }

    if (code === 0 && fs.existsSync(outputPath)) {
      const stats = fs.statSync(outputPath);
      nextJob.status = 'completed';
      nextJob.progress = 100;
      nextJob.etaSeconds = 0;
      nextJob.outputSizeBytes = stats.size;
      nextJob.completedAt = Date.now();
    } else {
      nextJob.status = 'failed';
      nextJob.error =
        stderrLog
          .split(/\r?\n/)
          .filter(Boolean)
          .slice(-2)
          .join(' ') || `FFmpeg exited with code ${code}`;
    }

    broadcastJobs();
    processQueue();
  });

  child.on('error', (err) => {
    activeCount = Math.max(0, activeCount - 1);
    nextJob.process = undefined;
    nextJob.status = 'failed';
    nextJob.error = err.message;
    broadcastJobs();
    processQueue();
  });

  // Trigger another worker if capacity remains
  if (activeCount < MAX_CONCURRENT_JOBS) {
    processQueue();
  }
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '';
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB limit
    files: 20,
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // SSE stream for live job progress
  app.get('/api/jobs/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    const initial = JSON.stringify({
      type: 'jobs_update',
      jobs: Array.from(jobs.values())
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(serializeJob),
    });
    res.write(`data: ${initial}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // List sources & jobs
  app.get('/api/media/sources', (_req, res) => {
    const list = Array.from(sources.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(serializeSource);
    res.json({ sources: list });
  });

  app.get('/api/jobs', (_req, res) => {
    const list = Array.from(jobs.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(serializeJob);
    res.json({ jobs: list });
  });

  // Multipart upload
  app.post('/api/media/upload', upload.array('files', 20), async (req, res) => {
    try {
      const uploaded = (req.files as Express.Multer.File[]) || [];
      if (uploaded.length === 0) {
        return res.status(400).json({ error: 'No media files provided.' });
      }

      const records: SourceFileRecord[] = [];
      for (const file of uploaded) {
        const id = crypto.randomUUID();
        const ext = path.extname(file.originalname).replace('.', '').toLowerCase() || 'bin';
        const metadata = await probeMedia(file.path);
        const record: InternalSource = {
          id,
          originalName: file.originalname,
          extension: ext,
          mimeType: file.mimetype || 'application/octet-stream',
          sizeBytes: file.size,
          sourceType: 'local',
          metadata,
          createdAt: Date.now(),
          filePath: file.path,
        };
        sources.set(id, record);
        records.push(serializeSource(record));
      }

      res.json({ files: records });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Upload failed' });
    }
  });

  // Generate real FFmpeg sample media for instant testing
  app.post('/api/media/sample', async (req, res) => {
    try {
      const kind = req.body?.kind === 'audio' ? 'audio' : 'video';
      const id = crypto.randomUUID();
      const fileName = kind === 'audio' ? 'studio_sample_tone.wav' : 'studio_sample_clip.mp4';
      const outPath = path.join(UPLOAD_DIR, `${id}_${fileName}`);

      if (kind === 'audio') {
        await execFileAsync('ffmpeg', [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=440:duration=6',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=554.37:duration=6',
          '-filter_complex',
          '[0:a][1:a]amix=inputs=2:duration=shortest,afade=t=in:ss=0:d=0.4,afade=t=out:st=5.2:d=0.8',
          '-c:a',
          'pcm_s16le',
          outPath,
        ]);
      } else {
        await execFileAsync('ffmpeg', [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'testsrc2=size=1280x720:rate=30:duration=5',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=523.25:duration=5',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          outPath,
        ]);
      }

      const stats = fs.statSync(outPath);
      const metadata = await probeMedia(outPath);
      const record: InternalSource = {
        id,
        originalName: fileName,
        extension: kind === 'audio' ? 'wav' : 'mp4',
        mimeType: kind === 'audio' ? 'audio/wav' : 'video/mp4',
        sizeBytes: stats.size,
        sourceType: 'sample',
        metadata,
        createdAt: Date.now(),
        filePath: outPath,
      };
      sources.set(id, record);
      res.json({ file: serializeSource(record) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create sample clip' });
    }
  });

  // Import directly from Google Drive using client Bearer token
  app.post('/api/media/import-drive', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Google Drive authorization required.' });
      }
      const { fileId, fileName, mimeType } = req.body || {};
      if (!fileId || !fileName) {
        return res.status(400).json({ error: 'Missing Drive fileId or fileName.' });
      }

      const driveRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        {
          headers: { Authorization: authHeader },
        }
      );

      if (!driveRes.ok) {
        const msg = await driveRes.text();
        return res.status(driveRes.status).json({ error: `Drive download failed: ${msg.slice(0, 200)}` });
      }

      const id = crypto.randomUUID();
      const ext = path.extname(fileName).replace('.', '').toLowerCase() || 'bin';
      const destPath = path.join(UPLOAD_DIR, `${id}.${ext}`);

      const arrayBuf = await driveRes.arrayBuffer();
      fs.writeFileSync(destPath, Buffer.from(arrayBuf));

      const stats = fs.statSync(destPath);
      const metadata = await probeMedia(destPath);
      const record: InternalSource = {
        id,
        originalName: fileName,
        extension: ext,
        mimeType: mimeType || 'application/octet-stream',
        sizeBytes: stats.size,
        sourceType: 'drive',
        driveFileId: fileId,
        metadata,
        createdAt: Date.now(),
        filePath: destPath,
      };
      sources.set(id, record);
      res.json({ file: serializeSource(record) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Drive import failed' });
    }
  });

  // Import from direct media URL
  app.post('/api/media/import-url', async (req, res) => {
    try {
      const rawUrl = String(req.body?.url || '').trim();
      if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
        return res.status(400).json({ error: 'Please provide a valid http(s) media URL.' });
      }

      const response = await fetch(rawUrl);
      if (!response.ok) {
        return res.status(400).json({ error: `Remote server returned ${response.status}` });
      }

      const urlPath = new URL(rawUrl).pathname;
      const baseName = path.basename(urlPath) || 'remote_media.mp4';
      const ext = path.extname(baseName).replace('.', '').toLowerCase() || 'mp4';
      const id = crypto.randomUUID();
      const destPath = path.join(UPLOAD_DIR, `${id}.${ext}`);

      const buf = Buffer.from(await response.arrayBuffer());
      if (buf.length === 0) {
        return res.status(400).json({ error: 'Remote URL returned empty content.' });
      }
      fs.writeFileSync(destPath, buf);

      const metadata = await probeMedia(destPath);
      const record: InternalSource = {
        id,
        originalName: baseName,
        extension: ext,
        mimeType: response.headers.get('content-type') || 'application/octet-stream',
        sizeBytes: buf.length,
        sourceType: 'url',
        metadata,
        createdAt: Date.now(),
        filePath: destPath,
      };
      sources.set(id, record);
      res.json({ file: serializeSource(record) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'URL import failed' });
    }
  });

  // Queue conversion jobs (single or batch)
  app.post('/api/jobs/convert', (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [req.body];
    const created: ConversionJob[] = [];

    for (const item of items) {
      if (!item?.sourceFileId || !item?.targetFormat) continue;
      const src = sources.get(String(item.sourceFileId));
      if (!src) continue;

      const targetFormat = String(item.targetFormat).toLowerCase();
      if (!FORMAT_MIME_MAP[targetFormat]) continue;

      const mergedOptions: ConversionOptions = {
        ...DEFAULT_OPTIONS,
        ...(item.options || {}),
      };

      const job: InternalJob = {
        id: crypto.randomUUID(),
        sourceFileId: src.id,
        sourceName: src.originalName,
        sourceExtension: src.extension,
        sourceSizeBytes: src.sizeBytes,
        sourceMetadata: src.metadata,
        targetFormat,
        presetId: item.presetId ? String(item.presetId) : undefined,
        presetName: item.presetName ? String(item.presetName) : undefined,
        options: mergedOptions,
        status: 'queued',
        progress: 0,
        createdAt: Date.now(),
      };

      jobs.set(job.id, job);
      created.push(serializeJob(job));
    }

    if (created.length === 0) {
      return res.status(400).json({ error: 'No valid conversion jobs could be queued.' });
    }

    broadcastJobs();
    processQueue();
    res.json({ jobs: created });
  });

  // Cancel job
  app.post('/api/jobs/:id/cancel', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    if (job.status === 'queued' || job.status === 'processing') {
      job.status = 'canceled';
      if (job.process) {
        job.process.kill('SIGKILL');
      }
      broadcastJobs();
    }
    res.json({ job: serializeJob(job) });
  });

  // Delete job
  app.delete('/api/jobs/:id', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });

    if (job.process) {
      job.status = 'canceled';
      job.process.kill('SIGKILL');
    }
    if (job.outputPath && fs.existsSync(job.outputPath)) {
      try {
        fs.unlinkSync(job.outputPath);
      } catch {
        // ignore
      }
    }
    jobs.delete(req.params.id);
    broadcastJobs();
    res.json({ ok: true });
  });

  // Stream source file with Range support for media preview
  app.get('/api/files/source/:id', (req, res) => {
    const src = sources.get(req.params.id);
    if (!src || !fs.existsSync(src.filePath)) {
      return res.status(404).json({ error: 'Source file not found' });
    }
    streamFileWithRange(req, res, src.filePath, src.mimeType, src.originalName, false);
  });

  // Stream or download converted output file
  app.get('/api/files/output/:id', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job || !job.outputPath || !fs.existsSync(job.outputPath)) {
      return res.status(404).json({ error: 'Converted file not found' });
    }
    const asDownload = req.query.download === '1';
    streamFileWithRange(
      req,
      res,
      job.outputPath,
      job.outputMimeType || 'application/octet-stream',
      job.outputName || `converted.${job.targetFormat}`,
      asDownload
    );
  });

  // Batch ZIP download
  app.post('/api/files/zip', (req, res) => {
    const jobIds: string[] = Array.isArray(req.body?.jobIds) ? req.body.jobIds : [];
    const completedJobs = jobIds
      .map((id) => jobs.get(id))
      .filter((j): j is InternalJob => Boolean(j && j.status === 'completed' && j.outputPath && fs.existsSync(j.outputPath)));

    if (completedJobs.length === 0) {
      return res.status(400).json({ error: 'No completed files available to archive.' });
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="fluxconvert_batch.zip"');

    const archive = new ZipArchive({ zlib: { level: 5 } });
    archive.on('error', (err: Error) => {
      if (!res.headersSent) res.status(500).json({ error: err.message });
    });
    archive.pipe(res);

    const usedNames = new Set<string>();
    for (const job of completedJobs) {
      let name = job.outputName || `${job.id}.${job.targetFormat}`;
      if (usedNames.has(name)) {
        const parsed = path.parse(name);
        name = `${parsed.name}_${job.id.slice(0, 4)}${parsed.ext}`;
      }
      usedNames.add(name);
      archive.file(job.outputPath!, { name });
    }

    archive.finalize();
  });

  // Export converted output directly to Google Drive
  app.post('/api/drive/export/:jobId', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Google Drive authorization required.' });
      }
      const job = jobs.get(req.params.jobId);
      if (!job || job.status !== 'completed' || !job.outputPath || !fs.existsSync(job.outputPath)) {
        return res.status(404).json({ error: 'Completed conversion output not found.' });
      }

      const fileBuffer = fs.readFileSync(job.outputPath);
      const metadata = JSON.stringify({
        name: job.outputName || `converted.${job.targetFormat}`,
        mimeType: job.outputMimeType || 'application/octet-stream',
      });

      const boundary = `fluxconvert_${crypto.randomUUID().replace(/-/g, '')}`;
      const bodyParts = [
        Buffer.from(
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${
            job.outputMimeType || 'application/octet-stream'
          }\r\n\r\n`
        ),
        fileBuffer,
        Buffer.from(`\r\n--${boundary}--`),
      ];
      const multipartBody = Buffer.concat(bodyParts);

      const driveRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
        {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        }
      );

      if (!driveRes.ok) {
        const errText = await driveRes.text();
        return res.status(driveRes.status).json({ error: `Drive upload failed: ${errText.slice(0, 200)}` });
      }

      const driveData = (await driveRes.json()) as { id: string; name: string; webViewLink?: string };
      job.driveExportedId = driveData.id;
      job.driveExportedLink = driveData.webViewLink;
      broadcastJobs();

      res.json({ driveFile: driveData, job: serializeJob(job) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Drive export failed' });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Mount Vite middleware in dev, or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FluxConvert server listening on http://0.0.0.0:${PORT}`);
  });
}

function streamFileWithRange(
  req: express.Request,
  res: express.Response,
  filePath: string,
  mimeType: string,
  downloadName: string,
  asDownload: boolean
) {
  const stat = fs.statSync(filePath);
  const total = stat.size;

  if (asDownload) {
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(downloadName)}"`);
  }

  const range = req.headers.range;
  if (range && !asDownload) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mimeType,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': total,
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(filePath).pipe(res);
  }
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
