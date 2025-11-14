# Visionary Video Studio

Craft narrated slideshows directly in the browser. Upload images, fine-tune clip durations, optionally blend in an audio track, and render a polished MP4 using ffmpeg.wasm.

## 🚀 Quick Start

```bash
npm install
npm run dev
```

Visit `http://localhost:3000` to build your video.

## 📦 Commands

- `npm run dev` – start the Next.js dev server
- `npm run build` – compile a production bundle
- `npm run start` – run the production build
- `npm run lint` – lint the project (Next.js + ESLint)

## ✨ Features

- Drag-and-drop storyboard builder with live thumbnails
- Per-slide duration controls and reordering tools
- Resolution presets (horizontal, square, vertical)
- Optional audio bed with automatic trimming
- In-browser ffmpeg rendering to H.264 MP4
- Downloadable preview without leaving the page

## 🛠️ Tech Stack

- Next.js 14 App Router
- React 18 with client components
- ffmpeg.wasm (`@ffmpeg/ffmpeg`)
- Modern CSS without additional frameworks

## 📁 Structure

```
app/
  layout.tsx      # Root layout and global styles import
  page.tsx        # Main video authoring interface
  globals.css     # Design system + layout styles
next.config.mjs   # Next.js configuration
package.json      # Scripts and dependencies
tsconfig.json     # TypeScript configuration
```

## 📄 License

MIT © Visionary Video Studio
