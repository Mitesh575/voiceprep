"use client";

/**
 * Browser audio capture + 16kHz mono 16-bit PCM WAV converter.
 * Used both for "Replay my answers" playback and for sending
 * compliant 16kHz WAV base64 payloads to Wispr Flow REST STT.
 */

export interface RecordedClip {
  blob: Blob;
  audioUrl: string;
  durationSeconds: number;
}

function chooseSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return undefined;
}

export class AnswerAudioRecorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private startedAt = 0;

  getStream(): MediaStream | null {
    return this.stream;
  }

  private hasLiveStream(): boolean {
    return Boolean(
      this.stream &&
        this.stream.getAudioTracks().some((t) => t.readyState === "live")
    );
  }

  async start(reuseStream = false): Promise<boolean> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      return false;
    }

    try {
      if (!reuseStream || !this.hasLiveStream()) {
        this.cleanupStream();
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      }
      const mimeType = chooseSupportedMimeType();
      this.chunks = [];
      this.recorder = mimeType
        ? new MediaRecorder(this.stream!, { mimeType })
        : new MediaRecorder(this.stream!);

      this.recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          this.chunks.push(event.data);
        }
      };

      this.startedAt = Date.now();
      this.recorder.start(250);
      return true;
    } catch (err) {
      this.cleanupStream();
      throw err;
    }
  }

  async stop(keepStreamOpen = false): Promise<RecordedClip | null> {
    const recorder = this.recorder;
    if (!recorder) {
      if (!keepStreamOpen) this.cleanupStream();
      return null;
    }

    const durationSeconds = Math.max(
      1,
      Math.round((Date.now() - this.startedAt) / 1000)
    );

    if (recorder.state === "inactive") {
      if (!keepStreamOpen) this.cleanupStream();
      return null;
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      recorder.onstop = () => {
        if (this.chunks.length === 0) {
          resolve(null);
          return;
        }
        resolve(
          new Blob(this.chunks, {
            type: recorder.mimeType || "audio/webm",
          })
        );
      };
      recorder.onerror = () => resolve(null);
      try {
        recorder.stop();
      } catch {
        resolve(null);
      }
    });

    this.recorder = null;
    this.chunks = [];
    if (!keepStreamOpen) {
      this.cleanupStream();
    }

    if (!blob || blob.size === 0) return null;
    return {
      blob,
      audioUrl: URL.createObjectURL(blob),
      durationSeconds,
    };
  }

  releaseStream(): void {
    this.cleanupStream();
  }

  abort(): void {
    try {
      if (this.recorder && this.recorder.state !== "inactive") {
        this.recorder.stop();
      }
    } catch {
      // Ignore abort errors
    }
    this.recorder = null;
    this.chunks = [];
    this.cleanupStream();
  }

  private cleanupStream(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }
}

function writeAsciiString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i += 1) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeMono16kWav(samples: Float32Array): ArrayBuffer {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  writeAsciiString(view, 0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeAsciiString(view, 8, "WAVE");
  writeAsciiString(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format = PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, 16000, true); // Sample rate 16 kHz
  view.setUint32(28, 16000 * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAsciiString(view, 36, "data");
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    );
    offset += 2;
  }

  return buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function blobToBase64WithMime(
  blob: Blob
): Promise<{ base64: string; mimeType: string }> {
  return blob.arrayBuffer().then((buffer) => ({
    base64: arrayBufferToBase64(buffer),
    mimeType: blob.type ? blob.type.split(";")[0] : "audio/webm",
  }));
}

/**
 * Converts a browser-recorded audio Blob into base64-encoded 16kHz mono
 * 16-bit PCM WAV required by the Wispr Flow REST API.
 */
export async function blobToWisprBase64Wav(blob: Blob): Promise<string> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error("Web AudioContext is unavailable in this browser.");
  }

  const rawBuffer = await blob.arrayBuffer();
  const decodeCtx = new AudioCtx();
  try {
    const decoded = await decodeCtx.decodeAudioData(rawBuffer.slice(0));
    const targetSampleRate = 16000;
    const frameCount = Math.max(
      1,
      Math.ceil(decoded.duration * targetSampleRate)
    );

    const offlineCtx = new OfflineAudioContext(1, frameCount, targetSampleRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    const channelData = rendered.getChannelData(0);
    const wavBuffer = encodeMono16kWav(channelData);
    return arrayBufferToBase64(wavBuffer);
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }
}
