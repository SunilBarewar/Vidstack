/** The address of a video's embed player. */
export function embedUrl(videoId: string, origin = window.location.origin): string {
  return `${origin}/embed/${encodeURIComponent(videoId)}`;
}

/** The HTML to paste into a website to show the video. */
export function embedCode(videoId: string, title: string, origin?: string): string {
  const safeTitle = title.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<iframe src="${embedUrl(videoId, origin)}" title="${safeTitle}" width="640" height="360" style="border:0;max-width:100%" allow="fullscreen" allowfullscreen></iframe>`;
}
