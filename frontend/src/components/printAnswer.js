export function printAnswer({ question, answer, project, source }) {
  const frame = document.createElement("iframe");
  frame.title = "Printable answer";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none";
  document.body.append(frame);
  const doc = frame.contentDocument;
  const view = frame.contentWindow;
  if (!doc || !view) {
    frame.remove();
    throw new Error("Could not open the PDF print view.");
  }

  doc.title = "Universal Chatbot - Answer";
  doc.documentElement.lang = document.documentElement.lang || "en";
  const style = doc.createElement("style");
  style.textContent = `
    @page { size: A4; margin: 19mm; }
    body { font: 11pt/1.65 system-ui, "Nirmala UI", sans-serif; color: #15233c; margin: 0; }
    h1 { color: #39478b; margin: 0; font-size: 25pt; }
    h2 { font-size: 13pt; margin: 22px 0 8px; break-after: avoid; }
    .meta { border-bottom: 2px solid #626caa; padding-bottom: 12px; color: #425471; }
    .content { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 0; }
  `;
  doc.head.append(style);
  function add(tag, value, className) {
    const node = doc.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    doc.body.append(node);
  }
  add("h1", "Universal Chatbot");
  add("p", [project, source, new Date().toLocaleDateString()].filter(Boolean).join(" · "), "meta");
  add("h2", "Question");
  add("p", question, "content");
  add("h2", "Answer");
  add("p", answer, "content");
  view.addEventListener("afterprint", () => frame.remove(), { once: true });
  try {
    view.focus();
    view.print();
  } catch (error) {
    frame.remove();
    throw error;
  }
}
