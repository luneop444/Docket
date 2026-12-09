/**
 * Web: a text field that focuses itself as its page slides in (sign-in, the code, first name) made
 * the browser scroll the sliding card into view at once, so the push arrived as a cut (Edward,
 * 8 Dec). Fields here focus without that scroll; the slide brings the page in, and the phone's
 * keyboard still lifts a field into view as it always does.
 */
for (const El of [HTMLInputElement, HTMLTextAreaElement]) {
  const focus = El.prototype.focus;
  El.prototype.focus = function (options?: FocusOptions) {
    focus.call(this, { preventScroll: true, ...options });
  };
}
export {};
