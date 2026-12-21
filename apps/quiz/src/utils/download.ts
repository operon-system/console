/** Triggers a browser file download for an arbitrary Blob and revokes the object URL shortly after. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Triggers a browser file download for UTF-8 text content. */
export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  downloadBlob(filename, new Blob([content], { type: mimeType }));
}
