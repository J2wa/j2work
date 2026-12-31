"use client";
import { useEffect, useRef, useState } from "react";
import { wave, signal } from "@/lib/verification/wav";
import { styles as s } from "../linguists/shared";

export function Recorder({
  limit,
  min,
  save,
  test = false,
}: {
  limit: number;
  min: number;
  save?: (blob: Blob) => Promise<boolean>;
  test?: boolean;
}) {
  const [elapsed, time] = useState(0),
    [busy, setBusy] = useState(false),
    [running, set] = useState(false);
  const [problem, error] = useState(""),
    [preview, show] = useState(""),
    [warning, warn] = useState("");
  const device = useRef<MediaRecorder | null>(null),
    canvas = useRef<HTMLCanvasElement | null>(null),
    url = useRef(""),
    saved = useRef<Blob | null>(null),
    alive = useRef(true);
  const dispose = useRef(() => {});
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      dispose.current();
      URL.revokeObjectURL(url.current);
    };
  }, []);
  function draw(values: number[]) {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, 480, 66);
    g.fillStyle = "#1552be";
    const step = 480 / values.length;
    values.forEach((v, i) => {
      const height = Math.max(1, Math.min(64, Math.abs(v) * 150));
      g.fillRect(i * step, 33 - height / 2, Math.max(1, step * 0.85), height);
    });
  }
  async function load(blob: Blob) {
    error("");
    warn("");
    show("");
    saved.current = null;
    setBusy(true);
    try {
      if (blob.size > 24000000) throw Error("Select a recording under 24 MB.");
      const offline = new OfflineAudioContext(1, 16000, 16000);
      const data = await offline.decodeAudioData(await blob.arrayBuffer());
      if (data.duration < min || data.duration > limit + 1)
        throw Error("Record between " + min + " and " + limit + " seconds.");
      const a = new Int16Array(Math.min(limit * 16000, data.length));
      for (let ch = 0; ch < data.numberOfChannels; ch++) {
        const v = data.getChannelData(ch);
        for (let i = 0; i < a.length; i++)
          a[i] += Math.round(
            (Math.max(-1, Math.min(1, v[i])) * 32760) / data.numberOfChannels,
          );
      }
      const check = signal(a);
      draw(check.bars);
      warn(
        [
          check.quiet ? "Very quiet. Move closer to the microphone." : "",
          check.noisy ? "Possible background noise. Try a quieter room." : "",
          check.clipping
            ? "Possible clipping. Move away from the microphone."
            : "",
        ]
          .filter(Boolean)
          .join(" ") || "No obvious volume or noise issues.",
      );
      time(a.length / 16000);
      if (check.peak <= 0.01) throw Error("No clear sound detected.");
      const file = new Blob([new Uint8Array(wave(new Uint8Array(a.buffer)))], {
        type: "audio/wav",
      });
      URL.revokeObjectURL(url.current);
      if (!alive.current) return;
      url.current = URL.createObjectURL(file);
      saved.current = file;
      show(url.current);
    } catch (e) {
      error(
        e instanceof DOMException
          ? "Cannot play this audio. Try WAV, M4A or WebM."
          : String(e).replace("Error: ", ""),
      );
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    setBusy(true);
    error("");
    warn("");
    show("");
    time(0);
    let context: AudioContext | undefined, stream: MediaStream | undefined;
    try {
      context = new AudioContext();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        await context.close();
        return;
      }
      const rec = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      device.current = rec;
      rec.start();
      const started = performance.now();
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(data);
        draw(Array.from(data));
        const n = (performance.now() - started) / 1000;
        time(n);
        if (n >= limit && rec.state === "recording") rec.stop();
      }, 100);
      dispose.current = () => {
        clearInterval(timer);
        stream?.getTracks().forEach((t) => t.stop());
        if (context?.state !== "closed") void context?.close();
      };
      rec.onstop = () => {
        dispose.current();
        if (alive.current) {
          set(false);
          void load(new Blob(parts, { type: rec.mimeType }));
        }
      };
      set(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      void context?.close();
      error("Allow microphone access or choose an existing audio file.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.stack}>
      <canvas
        width="480"
        height="66"
        style={{
          width: "100%",
          height: 56,
          background: "#e4edfd",
          borderRadius: 10,
        }}
        ref={canvas}
        aria-label="Audio waveform"
      />
      <small>
        {elapsed.toFixed(1)}s · {min}–{limit}s
      </small>
      <div className={s.row}>
        {running ? (
          <button
            type="button"
            onClick={() => {
              if (device.current?.state === "recording") device.current.stop();
            }}
          >
            Stop recording
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={start}>
            {test ? "Test microphone" : preview ? "Record again" : "Record"}
          </button>
        )}
        {!test && !running && (
          <label>
            Or upload audio
            <input
              type="file"
              accept="audio/*"
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void load(f);
              }}
            />
          </label>
        )}
      </div>
      {preview && !running && <audio src={preview} controls />}
      {warning && <small role="status">{warning}</small>}
      {problem && <p role="alert">{problem}</p>}
      {save && preview && !running && (
        <button
          className={s.primary}
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              if (await save(saved.current!)) show("");
            } catch {
              error("Recording was not saved. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Use this recording
        </button>
      )}
    </div>
  );
}
