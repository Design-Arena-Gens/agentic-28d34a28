'use client';
/* eslint-disable @next/next/no-img-element */

import { ChangeEvent, DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';

type Clip = {
  id: string;
  file: File;
  name: string;
  url: string;
  duration: number;
};

type Resolution = {
  id: string;
  label: string;
  width: number;
  height: number;
};

const resolutions: Resolution[] = [
  { id: '1080p', label: '1080p (1920x1080)', width: 1920, height: 1080 },
  { id: '720p', label: '720p (1280x720)', width: 1280, height: 720 },
  { id: 'square', label: 'Square (1080x1080)', width: 1080, height: 1080 },
  { id: 'vertical', label: 'Vertical (1080x1920)', width: 1080, height: 1920 }
];

const fpsOptions = [24, 25, 30];

export default function Home() {
  const [clips, setClips] = useState<Clip[]>([]);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string>('Drop images to begin building your video.');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [ffmpegReady, setFfmpegReady] = useState<boolean>(false);
  const [selectedResolution, setSelectedResolution] = useState<Resolution>(resolutions[0]);
  const [selectedFps, setSelectedFps] = useState<number>(30);
  const dragOverlayRef = useRef<HTMLDivElement | null>(null);
  const ffmpegRef = useRef<FFmpeg | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadFFmpeg() {
      if (!ffmpegRef.current) {
        ffmpegRef.current = new FFmpeg();
      }

      const ffmpegInstance = ffmpegRef.current;

      try {
        setStatus('Loading video engine (ffmpeg.wasm)...');
        if (!ffmpegInstance.loaded) {
          await ffmpegInstance.load();
        }
        if (!cancelled) {
          setFfmpegReady(true);
          setStatus('Video engine ready. Add your images below.');
        }
      } catch (error) {
        console.error('Failed to load ffmpeg', error);
        if (!cancelled) {
          setStatus('Error loading video engine. Refresh and try again.');
        }
      }
    }
    loadFFmpeg();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      clips.forEach((clip) => URL.revokeObjectURL(clip.url));
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [clips, videoUrl]);

  const updateClipDuration = useCallback((id: string, duration: number) => {
    setClips((prev) =>
      prev.map((clip) => (clip.id === id ? { ...clip, duration: Math.max(0.5, duration) } : clip))
    );
  }, []);

  const removeClip = useCallback((id: string) => {
    setClips((prev) => {
      const clip = prev.find((item) => item.id === id);
      if (clip) {
        URL.revokeObjectURL(clip.url);
      }
      return prev.filter((item) => item.id !== id);
    });
  }, []);

  const addClipsFromFiles = useCallback((files: FileList | null) => {
    if (!files?.length) return;
    const nextClips: Clip[] = Array.from(files)
      .filter((file) => file.type.startsWith('image/'))
      .map((file) => ({
        id: crypto.randomUUID(),
        file,
        name: file.name,
        url: URL.createObjectURL(file),
        duration: 2.5
      }));

    if (!nextClips.length) {
      setStatus('No valid image files detected.');
      return;
    }

    setClips((prev) => [...prev, ...nextClips]);
    setStatus('Images ready. Adjust order and durations, then generate your video.');
  }, []);

  const handleImageInput = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    addClipsFromFiles(event.target.files);
    event.target.value = '';
  }, [addClipsFromFiles]);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      dragOverlayRef.current?.classList.remove('drop-active');
      addClipsFromFiles(event.dataTransfer.files);
    },
    [addClipsFromFiles]
  );

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragOverlayRef.current?.classList.add('drop-active');
  }, []);

  const handleDragLeave = useCallback(() => {
    dragOverlayRef.current?.classList.remove('drop-active');
  }, []);

  const moveClip = useCallback((id: string, direction: 'up' | 'down') => {
    setClips((prev) => {
      const index = prev.findIndex((clip) => clip.id === id);
      if (index < 0) {
        return prev;
      }
      const newIndex = direction === 'up' ? index - 1 : index + 1;
      if (newIndex < 0 || newIndex >= prev.length) {
        return prev;
      }
      const updated = [...prev];
      const [removed] = updated.splice(index, 1);
      updated.splice(newIndex, 0, removed);
      return updated;
    });
  }, []);

  const totalDuration = useMemo(
    () => clips.reduce((acc, clip) => acc + clip.duration, 0),
    [clips]
  );

  const generateVideo = useCallback(async () => {
    if (!ffmpegReady) {
      setStatus('Video engine is not ready yet.');
      return;
    }

    if (!clips.length) {
      setStatus('Add at least one image before generating.');
      return;
    }

    setIsProcessing(true);
    setStatus('Preparing assets...');

    const ffmpeg = ffmpegRef.current;
    if (!ffmpeg) {
      setStatus('Video engine not initialized.');
      return;
    }

    const safeNameMap = new Map<string, string>();
    const writtenFiles: string[] = [];
    let wroteAudio = false;

    try {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
        setVideoUrl('');
      }

      for (let index = 0; index < clips.length; index += 1) {
        const clip = clips[index];
        const extension = clip.file.name.split('.').pop() ?? 'png';
        const filename = `frame-${index}.${extension}`.toLowerCase().replace(/[^a-z0-9.\-]/g, '');
        safeNameMap.set(clip.id, filename);
        await ffmpeg.writeFile(filename, await fetchFile(clip.file));
        writtenFiles.push(filename);
      }

      if (audioFile) {
        await ffmpeg.writeFile('audio-track', await fetchFile(audioFile));
        wroteAudio = true;
      }

      const concatScript: string[] = [];
      clips.forEach((clip, index) => {
        const filename = safeNameMap.get(clip.id)!;
        concatScript.push(`file '${filename}'`);
        concatScript.push(`duration ${clip.duration.toFixed(2)}`);
        if (index === clips.length - 1) {
          concatScript.push(`file '${filename}'`);
        }
      });

      await ffmpeg.writeFile('concat.txt', concatScript.join('\n'));

      setStatus('Rendering video...');

      const args = [
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        'concat.txt',
        '-r',
        String(selectedFps),
        '-vf',
        `scale=${selectedResolution.width}:${selectedResolution.height}:force_original_aspect_ratio=decrease,pad=${selectedResolution.width}:${selectedResolution.height}:(ow-iw)/2:(oh-ih)/2,format=yuv420p`,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p'
      ];

      if (audioFile) {
        args.push(
          '-i',
          'audio-track',
          '-shortest',
          '-c:a',
          'aac',
          '-b:a',
          '192k'
        );
      }

      args.push('output.mp4');

      const resultCode = await ffmpeg.exec(args);
      if (resultCode !== 0) {
        throw new Error(`ffmpeg exited with code ${resultCode}`);
      }

      setStatus('Finalizing video...');
      const data = await ffmpeg.readFile('output.mp4');
      const outputBuffer =
        data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
      const blob = new Blob([outputBuffer], { type: 'video/mp4' });
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      setStatus('Video ready! Download or preview below.');
    } catch (error) {
      console.error(error);
      setStatus('Something went wrong while generating the video. Please try again.');
    } finally {
      setIsProcessing(false);
      const cleanupTasks = [
        ffmpeg.deleteFile('concat.txt'),
        ffmpeg.deleteFile('output.mp4'),
        ...writtenFiles.map((name) => ffmpeg.deleteFile(name))
      ];
      if (wroteAudio) {
        cleanupTasks.push(ffmpeg.deleteFile('audio-track'));
      }
      await Promise.allSettled(cleanupTasks);
    }
  }, [audioFile, clips, ffmpegReady, selectedFps, selectedResolution, videoUrl]);

  const handleAudioInput = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setStatus('Unsupported audio format. Please choose a valid audio file.');
      return;
    }
    setAudioFile(file);
    setStatus('Audio track attached. Ready to render!');
  }, []);

  const removeAudio = useCallback(() => {
    setAudioFile(null);
    setStatus('Audio track removed.');
  }, []);

  return (
    <main className="page">
      <header className="hero">
        <div>
          <h1>Visionary Video Studio</h1>
          <p>
            Transform still images into cinematic stories. Upload frames, set durations, blend in audio, and render a polished MP4 ready for any platform.
          </p>
        </div>
        <div className="status-card">
          <span className="status-label">Status</span>
          <span className="status-text">{status}</span>
          <span className="status-meta">
            {clips.length} clip{clips.length === 1 ? '' : 's'} · {totalDuration.toFixed(1)}s · {selectedFps} fps · {selectedResolution.label}
          </span>
        </div>
      </header>

      <section
        className="dropzone"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <div className="dropzone-overlay" ref={dragOverlayRef}>
          <span>Drop files to add</span>
        </div>
        <div className="dropzone-inner">
          <h2>Upload Slides</h2>
          <p>Drag and drop up to 30 images (PNG, JPG, WEBP) or browse your library.</p>
          <label className="upload-button">
            <input type="file" accept="image/*" multiple onChange={handleImageInput} />
            Add Images
          </label>
        </div>
      </section>

      {clips.length > 0 && (
        <section className="timeline">
          <div className="timeline-header">
            <h2>Storyboard</h2>
            <div className="timeline-controls">
              <label>
                Resolution
                <select
                  value={selectedResolution.id}
                  onChange={(event) =>
                    setSelectedResolution(
                      resolutions.find((preset) => preset.id === event.target.value) ?? resolutions[0]
                    )
                  }
                >
                  {resolutions.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Frame Rate
                <select
                  value={selectedFps}
                  onChange={(event) => setSelectedFps(Number(event.target.value))}
                >
                  {fpsOptions.map((fps) => (
                    <option key={fps} value={fps}>
                      {fps} fps
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <ul className="timeline-grid">
            {clips.map((clip, index) => (
              <li key={clip.id} className="timeline-item">
                <figure>
                  <img src={clip.url} alt={clip.name} />
                  <figcaption>
                    {index + 1}. {clip.name}
                  </figcaption>
                </figure>
                <div className="clip-controls">
                  <label>
                    Duration (s)
                    <input
                      type="number"
                      min={0.5}
                      step={0.1}
                      value={clip.duration}
                      onChange={(event) => updateClipDuration(clip.id, Number(event.target.value))}
                    />
                  </label>
                  <div className="reorder">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveClip(clip.id, 'up')}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={index === clips.length - 1}
                      onClick={() => moveClip(clip.id, 'down')}
                    >
                      ↓
                    </button>
                  </div>
                </div>
                <button type="button" className="remove" onClick={() => removeClip(clip.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="audio">
        <h2>Audio Track</h2>
        <p>Optional: attach background music or narration.</p>
        <div className="audio-controls">
          <label className="upload-button alt">
            <input type="file" accept="audio/*" onChange={handleAudioInput} />
            {audioFile ? 'Replace Audio' : 'Upload Audio'}
          </label>
          {audioFile && (
            <div className="audio-meta">
              <span>{audioFile.name}</span>
              <button type="button" onClick={removeAudio}>
                Remove
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="actions">
        <button
          type="button"
          className="primary"
          onClick={generateVideo}
          disabled={isProcessing || !ffmpegReady || !clips.length}
        >
          {isProcessing ? 'Rendering…' : 'Generate Video'}
        </button>
      </section>

      {videoUrl && (
        <section className="preview">
          <h2>Preview & Download</h2>
          <video key={videoUrl} src={videoUrl} controls />
          <a href={videoUrl} download="visionary-video.mp4" className="primary">
            Download Video
          </a>
        </section>
      )}
    </main>
  );
}
