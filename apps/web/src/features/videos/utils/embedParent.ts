/**
 * The website that is showing the embed player in a frame, as an origin like
 * "https://example.com". `undefined` when the player is opened on its own rather than in a frame.
 * An empty string means it's framed but the page can't tell by whom.
 *
 * `ancestorOrigins` is the browser's own answer and can't be hidden by the website, but Firefox
 * doesn't have it, so the referrer is the fallback. A website can hide the referrer, which is why
 * an empty answer is treated as "not allowed" rather than "no website".
 */
export function framingOrigin(): string | undefined {
  if (window.self === window.top) return undefined;

  const ancestor = window.location.ancestorOrigins?.[0];
  if (ancestor && ancestor !== "null") return ancestor;

  try {
    return new URL(document.referrer).origin;
  } catch {
    return "";
  }
}
