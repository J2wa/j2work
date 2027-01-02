"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function JobHeaderImage({
  url,
  href,
  frameClassName,
  onStatusChange,
}: {
  url: string | null;
  href?: string;
  frameClassName?: string;
  onStatusChange?: (state: "loading" | "loaded" | "error") => void;
}) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [status, setStatus] = useState<{
    url: string | null;
    state: "loading" | "loaded" | "error";
  }>({ url, state: "loading" });

  const currentState = status.url === url ? status.state : "loading";

  useEffect(() => {
    if (!url) return;
    const img = imgRef.current;
    if (!img || !img.complete) return;
    const nextState = img.naturalWidth > 0 ? "loaded" : "error";
    const timer = window.setTimeout(() => {
      setStatus({ url, state: nextState });
      onStatusChange?.(nextState);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [url, onStatusChange]);

  if (!url || currentState === "error") return null;

  const isLoaded = currentState === "loaded";

  // Hosted images render directly; do not reserve an empty gray frame while loading or after failure.
  const imgEl = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={isLoaded ? "job-header-image" : "job-header-image-probe"}
      onLoad={() => {
        setStatus({ url, state: "loaded" });
        onStatusChange?.("loaded");
      }}
      onError={() => {
        setStatus({ url, state: "error" });
        onStatusChange?.("error");
      }}
    />
  );

  if (href && frameClassName) {
    if (!isLoaded) {
      return (
        <span aria-hidden="true" className="job-header-probe-wrap">
          {imgEl}
        </span>
      );
    }
    return (
      <Link href={href} className={frameClassName} aria-hidden="true" tabIndex={-1}>
        {imgEl}
      </Link>
    );
  }

  return imgEl;
}
