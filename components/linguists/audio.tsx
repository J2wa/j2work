"use client";
import { useEffect, useRef, useState } from "react";
import { styles } from "./shared";

export function Recorder({ onClip }: { onClip: (value: string) => void }) {
  const recorder = useRef<MediaRecorder | null>(null);
  const [state, setState] = useState(""),
    [preview, setPreview] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current) recorder.current.onstop = null;
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  function load(blob: Blob) {
    setPreview("");
    onClip("");
    if (blob.size >= 490000) {
      setState("Use a shorter recording under 490 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (!mounted.current) return;
      const data = String(reader.result);
      setPreview(data);
      onClip(data);
      setState("");
    };
    reader.readAsDataURL(blob);
  }
  async function start() {
    let stream: MediaStream | undefined;
    try {
      setState("Starting…");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const device = new MediaRecorder(stream, { audioBitsPerSecond: 48000 });
      recorder.current = device;
      const chunks: Blob[] = [];
      device.ondataavailable = (e) => chunks.push(e.data);
      const stop = setTimeout(() => {
        if (device.state === "recording") device.stop();
      }, 40000);
      device.onstop = () => {
        clearTimeout(stop);
        device.stream.getTracks().forEach((t) => t.stop());
        load(new Blob(chunks, { type: device.mimeType.split(";")[0] }));
      };
      device.start();
      setPreview("");
      onClip("");
      setState("Recording");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setState(
        "Microphone unavailable. Upload a file or request a live assessment.",
      );
    }
  }
  return (
    <div className={styles.stack}>
      {state === "Recording" ? (
        <button type="button" onClick={() => recorder.current?.stop()}>
          Stop recording
        </button>
      ) : (
        <>
          <button
            type="button"
            disabled={state === "Starting…"}
            onClick={start}
          >
            {preview ? "Record again" : "Record up to 40 seconds"}
          </button>
          <label>
            Or select audio · M4A, WebM or Ogg under 490 KB
            <input
              type="file"
              accept="audio/mp4,audio/ogg,audio/webm,.m4a"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) load(f);
              }}
            />
          </label>
        </>
      )}
      <small role="status">{state}</small>
      {preview && <audio controls src={preview} />}
    </div>
  );
}

export function Listen({ line, language }: { line: string; language: string }) {
  const [problem, setProblem] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  function speak() {
    if (!window.speechSynthesis) {
      setProblem(true);
      return;
    }
    const u = new SpeechSynthesisUtterance(line);
    u.lang = language.toLowerCase() === "english" ? "en-PH" : "fil-PH";
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang === u.lang) ||
      voices.find((v) =>
        (u.lang === "en-PH" ? /^en/i : /^(fil|tl)/i).test(v.lang),
      );
    if (!match && voices.length) {
      setProblem(true);
      return;
    }
    if (match) u.voice = match;
    u.onerror = () => setProblem(true);
    setProblem(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }
  return (
    <div>
      <button type="button" onClick={speak}>
        Play message
      </button>
      {problem && (
        <p role="status">
          No compatible voice available. Discard this draft and choose a live
          review.
        </p>
      )}
    </div>
  );
}
