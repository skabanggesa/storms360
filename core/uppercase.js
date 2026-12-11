// STORMS360 Global Uppercase Standard
// Converts user-entered display text to uppercase while preserving technical fields.
const SKIP_TYPES = new Set(["email", "password", "hidden", "number", "date", "datetime-local", "month", "week", "time", "color", "file", "checkbox", "radio", "range", "submit", "button", "reset"]);
const SKIP_NAME = /(^|[-_])(uid|email|password|token|apikey|api_key|documentid|docid|firebaseuid)([-_]|$)/i;

function shouldUppercase(el) {
  if (!(el instanceof HTMLElement)) return false;
  if (el.matches("[data-no-uppercase], [contenteditable='false']")) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  const type = (el.type || "text").toLowerCase();
  if (SKIP_TYPES.has(type)) return false;
  if (SKIP_NAME.test(`${el.id || ""}-${el.name || ""}`)) return false;
  if (el.dataset.uppercase === "false") return false;
  return ["text", "search", "tel", "url"].includes(type);
}

function convertElement(el) {
  if (!shouldUppercase(el) || el.value == null) return;
  const oldValue = el.value;
  const start = typeof el.selectionStart === "number" ? el.selectionStart : null;
  const end = typeof el.selectionEnd === "number" ? el.selectionEnd : null;
  const nextValue = oldValue.toLocaleUpperCase("ms-MY");
  if (nextValue === oldValue) return;
  el.value = nextValue;
  if (start !== null && end !== null) {
    try { el.setSelectionRange(start, end); } catch (_) {}
  }
}

function convertContentEditable(el) {
  if (!shouldUppercase(el) || !el.isContentEditable) return;
  const selection = window.getSelection();
  const range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
  el.textContent = (el.textContent || "").toLocaleUpperCase("ms-MY");
  if (range && selection) {
    try { selection.removeAllRanges(); selection.addRange(range); } catch (_) {}
  }
}

export function initGlobalUppercase() {
  if (document.documentElement.dataset.stormsUppercaseReady === "true") return;
  document.documentElement.dataset.stormsUppercaseReady = "true";

  // CSS provides uppercase appearance immediately; these handlers normalize actual values.
  document.addEventListener("input", event => {
    if (event.isComposing) return;
    const el = event.target;
    if (el instanceof HTMLElement && el.isContentEditable) convertContentEditable(el);
    else convertElement(el);
  }, true);

  document.addEventListener("change", event => convertElement(event.target), true);
  document.addEventListener("blur", event => convertElement(event.target), true);
  document.addEventListener("compositionend", event => convertElement(event.target), true);

  // Normalize pre-filled values and fields inserted later by the app.
  document.querySelectorAll("input, textarea, [contenteditable='true']").forEach(el => {
    if (el.isContentEditable) convertContentEditable(el);
    else convertElement(el);
  });

  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches?.("input, textarea, [contenteditable='true']")) {
          if (node.isContentEditable) convertContentEditable(node);
          else convertElement(node);
        }
        node.querySelectorAll?.("input, textarea, [contenteditable='true']").forEach(el => {
          if (el.isContentEditable) convertContentEditable(el);
          else convertElement(el);
        });
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
