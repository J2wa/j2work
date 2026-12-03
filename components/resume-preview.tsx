"use client";

import { useEffect, useRef, useState } from "react";
import { unzipSync, strFromU8 } from "fflate";
import { MAX_RESUME_SIZE } from "@/lib/validation";

const resumeDownload = "/api/resume/download";
const wordNamespaces = [
  "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  "http://purl.oclc.org/ooxml/wordprocessingml/main",
];

function docxText(bytes: Uint8Array) {
  const path = "word/document.xml";
  const xml = unzipSync(bytes, {
    filter: (entry) =>
      entry.name === path && entry.originalSize <= 20 * 1024 * 1024,
  })[path];
  if (!xml) return "";
  const document = new DOMParser().parseFromString(
    strFromU8(xml),
    "application/xml",
  );
  const namespace = document.documentElement.namespaceURI;
  if (!namespace || !wordNamespaces.includes(namespace)) return "";
  return Array.from(
    document.getElementsByTagNameNS(namespace, "p"),
    (paragraph) =>
      Array.from(paragraph.getElementsByTagNameNS(namespace, "*"), (part) => {
        if (part.localName === "t") return part.textContent ?? "";
        if (part.localName === "tab") return "\t";
        if (part.localName === "br" || part.localName === "cr") return "\n";
        return "";
      }).join(""),
  )
    .join("\n")
    .trim();
}

function DocxPreviewContent({
  file,
  downloadUrl,
}: {
  file?: File;
  downloadUrl: string;
}) {
  const [result, setResult] = useState<{
    file?: File;
    downloadUrl: string;
    text: string;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      let text = "";
      try {
        let source: Blob;
        if (file) {
          source = file;
        } else {
          const response = await fetch(downloadUrl, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("Could not load resume");
          source = await response.blob();
        }
        if (source.size <= MAX_RESUME_SIZE && !controller.signal.aborted) {
          text = docxText(new Uint8Array(await source.arrayBuffer()));
        }
      } catch {
        // The download remains available if the document has no readable text.
      }
      if (!controller.signal.aborted) setResult({ file, downloadUrl, text });
    }
    void read();
    return () => controller.abort();
  }, [file, downloadUrl]);

  if (!result || result.file !== file || result.downloadUrl !== downloadUrl)
    return <p role="status">Loading preview…</p>;
  return result.text ? (
    <div className="resume-preview-text" tabIndex={0} aria-label="Resume text">
      {result.text}
    </div>
  ) : (
    <p role="status">
      Text preview is unavailable for this document. Open the original file to
      review it.
    </p>
  );
}

function LocalPdfPreview({ file }: { file: File }) {
  const objectUrl = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    },
    [file],
  );

  return (
    <button
      type="button"
      className="text-link"
      onClick={() => {
        objectUrl.current ??= URL.createObjectURL(
          new Blob([file], { type: "application/pdf" }),
        );
        window.open(objectUrl.current, "_blank", "noopener,noreferrer");
      }}
    >
      Preview PDF <span className="sr-only">(opens in a new tab)</span>
    </button>
  );
}

export function ResumePreview({
  file,
  name,
  downloadUrl = resumeDownload,
}: {
  file?: File;
  name?: string | null;
  downloadUrl?: string;
}) {
  const [open, setOpen] = useState(false);
  if (/\.docx$/i.test(file?.name ?? name ?? "")) {
    return (
      <details
        className="resume-preview"
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary>Preview resume text</summary>
        {open && <DocxPreviewContent file={file} downloadUrl={downloadUrl} />}
      </details>
    );
  }
  if (file) return <LocalPdfPreview file={file} />;
  return (
    <a
      className="text-link"
      href={`${downloadUrl}?preview=1`}
      target="_blank"
      rel="noopener noreferrer"
    >
      Preview PDF <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
