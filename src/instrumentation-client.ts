/**
 * Runs after HTML is loaded and before React hydrates (Next.js instrumentation-client).
 * Kaspersky Safe Money / AV injects bis_skin_checked onto nodes, including Next.js
 * metadata wrappers, which React reports as a hydration mismatch.
 */
const BLOCKED_ATTRS = new Set(["bis_skin_checked"]);

const originalSetAttribute = Element.prototype.setAttribute;
Element.prototype.setAttribute = function setAttribute(name, value) {
  if (BLOCKED_ATTRS.has(String(name).toLowerCase())) return;
  return originalSetAttribute.call(this, name, value);
};

function stripBlockedAttributes(root: ParentNode | Element = document) {
  for (const name of BLOCKED_ATTRS) {
    if (root instanceof Element && root.hasAttribute(name)) root.removeAttribute(name);
    root.querySelectorAll(`[${name}]`).forEach((node) => node.removeAttribute(name));
  }
}

stripBlockedAttributes(document);
