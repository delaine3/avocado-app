"use client";

import { useEffect, useRef, useState } from "react";
import imageCompression from "browser-image-compression";

type Props = {
  name: string;
  id: string;
  multiple?: boolean;
};

const MAX_PHOTOS = 6;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

export default function CompressedImageInput({
  name,
  id,
  multiple = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const selectionVersion = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [status, setStatus] = useState("");

  // Keep the selected files in the real named input, including on iOS.
  // Do not submit while photos are being prepared or the selection is too large.
  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const preventPrematureSubmit = (event: Event) => {
      if (busy || error) {
        event.preventDefault();
        if (busy) setStatus("Preparing photos. Save once they are ready.");
      }
    };
    const reset = () => {
      selectionVersion.current++;
      setBusy(false);
      setError(false);
      setStatus("");
    };
    form.addEventListener("submit", preventPrematureSubmit, true);
    form.addEventListener("reset", reset);
    return () => {
      form.removeEventListener("submit", preventPrematureSubmit, true);
      form.removeEventListener("reset", reset);
    };
  }, [busy, error]);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    const version = ++selectionVersion.current;
    setError(false);

    if (files.length === 0) {
      setBusy(false);
      setStatus("");
      return;
    }
    if (files.length > MAX_PHOTOS) {
      setStatus("Please select no more than 6 photos at once, or clear the selection.");
      setError(true);
      setBusy(false);
      return;
    }

    setBusy(true);
    setStatus("Preparing photos...");

    try {
      const compressed = await Promise.all(files.map(async file => {
        const result = await imageCompression(file, {
          maxSizeMB: Math.min(1, 3.5 / files.length),
          maxWidthOrHeight: 1200,
          useWebWorker: true,
        });
        return new File([result], file.name, { type: result.type || file.type });
      }));
      if (version !== selectionVersion.current) return;

      const transfer = new DataTransfer();
      compressed.forEach(file => transfer.items.add(file));
      input.files = transfer.files;

      const total = compressed.reduce((sum, file) => sum + file.size, 0);
      if (total > MAX_TOTAL_BYTES) {
        setStatus("These photos are too large together. Try fewer or smaller photos.");
        setError(true);
      } else {
        setStatus(compressed.length === 1 ? "Photo ready to upload." : compressed.length + " photos ready to upload.");
      }
    } catch {
      if (version !== selectionVersion.current) return;
      // If compression is unavailable, the original selected images are
      // still attached to the visible file input.
      const total = files.reduce((sum, file) => sum + file.size, 0);
      if (total > MAX_TOTAL_BYTES) {
        setStatus("Could not compress these photos. Please select smaller images.");
        setError(true);
      } else {
        setStatus("Photos selected. Original images will be uploaded.");
      }
    } finally {
      if (version === selectionVersion.current) setBusy(false);
    }
  }

  return (
    <div>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="file"
        accept="image/*"
        multiple={multiple}
        onChange={handleFileChange}
        className="w-full rounded border px-4 py-3 outline-none"
        aria-describedby={`${id}-status`}
      />
      {(busy || error || status) && (
        <button type="button" className="mt-2 text-sm font-medium text-[#4a2c14] underline"
          onClick={() => {
            selectionVersion.current++;
            if (inputRef.current) inputRef.current.value = "";
            setBusy(false);
            setError(false);
            setStatus("");
          }}>Clear selection</button>
      )}
      <p
        id={`${id}-status`}
        role="status"
        aria-live="polite"
        className={`mt-2 text-sm ${error ? "text-red-800" : "text-stone-700"}`}
      >
        {status || (multiple ? "You can select up to 6 photos." : "")}
      </p>
    </div>
  );
}
