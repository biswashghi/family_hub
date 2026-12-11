import { useEffect, useRef, useState } from "react";
import { Camera, CloudUpload, FileText, Paperclip, X } from "lucide-react";

export function fileSize(bytes?: number) {
  if (bytes == null) return "";
  return bytes < 1048576
    ? Math.max(1, Math.ceil(bytes / 1024)) + " KB"
    : (bytes / 1048576).toFixed(1) + " MB";
}
export function fileTitle(file?: File) {
  return (
    file?.name
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim() || ""
  );
}
export function FilePicker({
  file,
  onPick,
  compact = false,
  disabled = false,
  purpose = "Choose a file",
}: {
  file?: File;
  onPick: (file?: File) => void;
  purpose?: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const browse = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [hover, setHover] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file || !/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function choose(files: FileList | null) {
    setHover(false);
    if (!files?.length || disabled) return;
    if (files.length > 1) return setError("Choose one file at a time.");
    if (!files[0].size || files[0].size > 25 * 1024 * 1024)
      return setError("Choose a nonempty file up to 25 MB.");
    setError("");
    onPick(files[0]);
  }
  return (
    <div
      className={
        "picker fullField" +
        (compact ? " compact" : "") +
        (hover ? " over" : "") +
        (file ? " picked" : "")
      }
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setHover(true);
      }}
      onDragLeave={() => setHover(false)}
      onDrop={(e) => {
        e.preventDefault();
        choose(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        disabled={disabled}
        type="file"
        ref={browse}
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        hidden
        disabled={disabled}
        type="file"
        ref={camera}
        capture="environment"
        accept="image/*"
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = "";
        }}
      />
      {file ? (
        <div className="fileInfo">
          {preview ? <img src={preview} alt="Selected file" /> : <FileText />}
          <span>
            <strong>{file.name}</strong>
            <small>{fileSize(file.size)}</small>
          </span>
          <button
            type="button"
            className="link"
            onClick={() => browse.current?.click()}
          >
            Change
          </button>
          <button
            type="button"
            aria-label="Remove file"
            className="icon"
            onClick={() => {
              setError("");
              onPick(undefined);
            }}
          >
            <X />
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="browse"
            disabled={disabled}
            onClick={() => browse.current?.click()}
          >
            {compact ? <Paperclip /> : <CloudUpload />}
            <span>
              {compact ? "Attach statement" : purpose}
              <small>
                {compact
                  ? "Optional · Saved in Documents"
                  : "or drop it here · Up to 25 MB"}
              </small>
            </span>
          </button>
          <button
            type="button"
            className="camera"
            disabled={disabled}
            onClick={() => camera.current?.click()}
          >
            <Camera />
            Take photo
          </button>
        </>
      )}
      {error && (
        <span className="formError" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
