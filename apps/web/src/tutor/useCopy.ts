import { useEffect, useState } from "react";

type CopyStatus = "idle" | "copied" | "failed";

export function useCopy(text: string) {
  const [status, setStatus] = useState<CopyStatus>("idle");
  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), 1500);
    return () => clearTimeout(timer);
  }, [status]);
  async function write() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }
  return { copied: status === "copied", failed: status === "failed", copy: () => void write() };
}
