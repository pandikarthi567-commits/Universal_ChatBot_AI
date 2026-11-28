export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function csvCell(value) {
  const string = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(string) ? "'" + string : string;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function exportAnswer(format, { question, answer, project, source, records }) {
  let content;
  let type = "text/plain";
  if (format === "json") {
    content = JSON.stringify({ project, source, question, answer, records }, null, 2);
    type = "application/json";
  } else if (format === "csv") {
    if (!Array.isArray(records) || !records.length) throw new Error("This answer has no structured data to export.");
    const columns = [...new Set(records.flatMap(row => Object.keys(row)))];
    content = "\uFEFF" + [columns.map(csvCell), ...records.map(row => columns.map(column => csvCell(row[column])))]
      .map(row => row.join(",")).join("\r\n");
    type = "text/csv";
  } else if (format === "md") {
    content = "# " + (project || "Universal Chatbot") + "\n\n## Question\n\n" + question + "\n\n## Answer\n\n" + answer;
    type = "text/markdown";
  } else if (format === "txt") {
    content = [project, source, "", question, "", answer].join("\n");
  } else {
    throw new Error("Unsupported export format.");
  }
  downloadBlob(new Blob([content], { type: type + ";charset=utf-8" }), "universal-chatbot-answer." + format);
}
