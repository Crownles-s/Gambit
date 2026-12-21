// The downloadable HTML injects its own asset map. Pages uses relative URLs.
export function asset(path) {
  return window.velvetFiles?.[path] ?? new URL(path, document.baseURI).href;
}
