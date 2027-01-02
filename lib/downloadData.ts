function installedOnApple(): boolean {
  return !!(navigator as Navigator & { standalone?: boolean }).standalone;
}

/** Fetches the export and hands it over as a file. */
export async function downloadMyData(): Promise<"done" | "slow_down" | "failed"> {
  try {
    const res = await fetch("/api/account/export", { method: "POST", cache: "no-store" });
    if (res.status === 429) return "slow_down";
    if (!res.ok) return "failed";
    const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "easylean-data.json";
    const file = new File([await res.blob()], name, { type: "application/json" });
    // An app on the iPhone home screen has no downloads: the share sheet offers "Save to Files" instead.
    if (installedOnApple() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return "done";
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return "done"; // closed the sheet
      }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return "done";
  } catch {
    return "failed";
  }
}
