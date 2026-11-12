/** Saves a blob through the browser as a file download. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Deferred: revoking right after click() has broken downloads in some WebKit versions.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
