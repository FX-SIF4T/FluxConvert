<div align="center">

# FluxConvert

**High-speed video and audio conversion studio with iOS-inspired frosted glass UI, custom mobile & desktop presets, live SSE progress tracking, and Google Drive integration.**

![React](https://img.shields.io/badge/React-19-0A84FF?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FFmpeg](https://img.shields.io/badge/Engine-FFmpeg%20%2B%20FFprobe-007808?style=flat-square&logo=ffmpeg&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Render%20%7C%20Railway-2496ED?style=flat-square&logo=docker&logoColor=white)

</div>

---

## Highlights

- **Universal Format Matrix** — Searchable split-pane `FROM → TO` selector supporting **11 audio formats** (`MP3`, `M4A`, `WAV`, `FLAC`, `AAC`, `OPUS`, `OGG`, `ALAC`, `AIFF`, `WMA`, `AC3`) and **7 video formats** (`MP4`, `MOV`, `WEBM`, `MKV`, `M4V`, `AVI`, `GIF`).
- **Mobile & Desktop Presets** — Built-in profiles (`iPhone & iOS Ready HEVC`, `Android Universal HD`, `Reels & Shorts 9:16`, `Desktop 4K Ultra`, `Web VP9`, `Hi-Fi Lossless FLAC`) plus persistent custom user presets.
- **High-Speed Batch Engine** — Multi-threaded FFmpeg worker pool (`MAX_CONCURRENT_JOBS = 3`) with real-time Server-Sent Events (`/api/jobs/stream`) for percentage, speed multiplier, and ETA.
- **Fine-Grained Codec & Trim Controls** — Configure `H.264` / `H.265` / `VP9`, quality CRF, resolution scaling, FPS, audio bitrate, sample rate, start/end trimming, playback speed (`0.5x–2.0x`), loudness normalization (`-16 LUFS`), and audio removal.
- **Preview, ZIP & Cloud Sync** — In-browser original vs. converted `<video>`/`<audio>` player, streaming batch `.zip` downloads via `archiver`, remote URL import, and **Google Drive** import/export via Firebase Auth OAuth.
- **iOS Glassmorphic Interface** — Adaptive dark/light mode, blurred translucent surfaces, responsive desktop dashboard, and thumb-zone mobile navigation.

---

## Project Structure

```text
├── server.ts                  # Express server, FFmpeg/FFprobe queue, SSE, ZIP & Drive proxy
├── src/
│   ├── App.tsx                # Main workspace (Converter, Dashboard, Presets, Google Drive)
│   ├── components/
│   │   ├── FormatSelectorPair.tsx
│   │   ├── ConversionOptionsSheet.tsx
│   │   ├── BatchDashboard.tsx
│   │   ├── MediaPreviewModal.tsx
│   │   ├── PresetsGallery.tsx
│   │   └── GoogleDriveBrowser.tsx
│   ├── data/formatsAndPresets.ts
│   ├── lib/googleDrive.ts     # Firebase Auth + in-memory Google Drive token handling
│   └── types/media.ts
├── Dockerfile                 # Node 22 + FFmpeg production image
├── render.yaml                # Render Blueprint (one-click Docker deploy)
└── railway.json               # Railway Docker deploy configuration
```

---

## Local Development

### Prerequisites

- **Node.js 22+**
- **FFmpeg & FFprobe** available on system `PATH`

### Run Locally

```bash
npm install
npm run dev
```

The app runs on `http://localhost:3000`.

### Build & Production Start

```bash
npm run build
npm start
```

---

## One-Click Deployment

FluxConvert includes production Docker configuration for container platforms:

- **Render**: Connect your GitHub repository — `render.yaml` automatically provisions a Docker web service using `Dockerfile` with health checks on `/api/health`.
- **Railway**: Connect your GitHub repository — `railway.json` builds directly from `Dockerfile` and exposes the dynamic `PORT`.
- **Docker**:
  ```bash
  docker build -t fluxconvert .
  docker run -p 3000:3000 fluxconvert
  ```

---

## API Overview

| Endpoint | Purpose |
| --- | --- |
| `POST /api/media/upload` | Upload up to 20 media files and extract `ffprobe` metadata |
| `POST /api/media/import-url` | Fetch remote media by direct HTTP(S) URL |
| `POST /api/media/import-drive` | Stream selected media directly from Google Drive |
| `POST /api/jobs/convert` | Enqueue single or batch FFmpeg conversion jobs |
| `GET /api/jobs/stream` | Real-time SSE stream for live progress, speed, and ETA |
| `POST /api/files/zip` | Stream a batch `.zip` archive of completed conversions |
| `POST /api/drive/export/:jobId` | Upload converted output back to Google Drive |
| `GET /api/health` | Container health check endpoint |

---

<div align="center">
  <sub>Built with precision — <strong>FluxConvert by Sifat</strong></sub>
</div>
