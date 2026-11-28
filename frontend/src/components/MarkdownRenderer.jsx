import React, { useState } from "react";
import { Copy, Check, ExternalLink } from "lucide-react";

/**
 * XSS-Safe, Zero-Dependency ChatGPT-Style Markdown & Table Renderer
 * Supports: Headings, Paragraphs, Lists, Tables, Code Blocks with Copy,
 * Bold, Italic, Inline Code, and Sanitized External Links.
 */

function sanitizeUrl(url) {
  if (!url || typeof url !== "string") return "#";
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)) {
    return trimmed;
  }
  return "#";
}

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3 rounded-xl border border-charcoal-700 bg-charcoal-900/90 overflow-hidden font-mono text-xs shadow-md">
      <div className="flex items-center justify-between border-b border-charcoal-700/60 bg-charcoal-800/80 px-3.5 py-1.5 text-steel-400">
        <span className="font-semibold uppercase tracking-wider text-[11px] text-steel-300">
          {language || "code"}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] hover:bg-charcoal-700 hover:text-ink transition-colors"
          title="Copy code"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-800" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <div className="p-3.5 overflow-x-auto text-steel-200 leading-relaxed font-mono selection:bg-coral-500/30">
        <pre className="m-0 whitespace-pre">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}

function renderInlineText(text) {
  if (!text) return null;

  // Split by code, bold, links, italic
  const parts = [];
  let remaining = text;
  let keyIdx = 0;

  while (remaining.length > 0) {
    // 1. Inline Code: `code`
    const codeMatch = remaining.match(/^`([^`]+)`/);
    if (codeMatch) {
      parts.push(
        <code
          key={`code-${keyIdx++}`}
          className="rounded bg-charcoal-800 border border-charcoal-700/80 px-1.5 py-0.5 font-mono text-[12px] text-coral-300"
        >
          {codeMatch[1]}
        </code>
      );
      remaining = remaining.slice(codeMatch[0].length);
      continue;
    }

    // 2. Bold text: **text**
    const boldMatch = remaining.match(/^\*\*([^*]+)\*\*/);
    if (boldMatch) {
      parts.push(
        <strong key={`bold-${keyIdx++}`} className="font-semibold text-ink">
          {renderInlineText(boldMatch[1])}
        </strong>
      );
      remaining = remaining.slice(boldMatch[0].length);
      continue;
    }

    // 3. Links: [text](url)
    const linkMatch = remaining.match(/^\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      const href = sanitizeUrl(linkMatch[2]);
      parts.push(
        <a
          key={`link-${keyIdx++}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 text-coral-400 hover:text-coral-300 underline underline-offset-2 transition-colors font-medium"
        >
          <span>{linkMatch[1]}</span>
          <ExternalLink className="h-3 w-3 inline-block ml-0.5" />
        </a>
      );
      remaining = remaining.slice(linkMatch[0].length);
      continue;
    }

    // 4. Italic text: *text* or _text_
    const italicMatch = remaining.match(/^(\*|_)([^*_]+)\1/);
    if (italicMatch) {
      parts.push(
        <em key={`italic-${keyIdx++}`} className="italic text-steel-200">
          {italicMatch[2]}
        </em>
      );
      remaining = remaining.slice(italicMatch[0].length);
      continue;
    }

    // Plain text chunk up to next delimiter
    const nextSpecial = remaining.search(/[`*_\[]/);
    if (nextSpecial === -1) {
      parts.push(<span key={`text-${keyIdx++}`}>{remaining}</span>);
      break;
    } else if (nextSpecial === 0) {
      parts.push(<span key={`char-${keyIdx++}`}>{remaining[0]}</span>);
      remaining = remaining.slice(1);
    } else {
      parts.push(<span key={`chunk-${keyIdx++}`}>{remaining.slice(0, nextSpecial)}</span>);
      remaining = remaining.slice(nextSpecial);
    }
  }

  return parts;
}

export default function MarkdownRenderer({ content, className = "" }) {
  if (!content) return null;

  // Split into lines to parse blocks
  const lines = content.split(/\r?\n/);
  const elements = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced Code Block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      elements.push(
        <CodeBlock key={`block-${blockKey++}`} language={lang} code={codeLines.join("\n")} />
      );
      continue;
    }

    // Table Detection: line has | and next line has |---
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      lines[i + 1].trim().includes("|") &&
      lines[i + 1].trim().includes("-")
    ) {
      const headerCells = line
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim());
      i += 2; // skip header and divider line

      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i]
          .split("|")
          .slice(1, -1)
          .map((c) => c.trim());
        rows.push(cells);
        i++;
      }

      elements.push(
        <div key={`table-${blockKey++}`} className="my-3 overflow-x-auto rounded-xl border border-charcoal-700 shadow-sm">
          <table className="min-w-full divide-y divide-charcoal-700 bg-charcoal-900/60 text-left text-xs">
            <thead className="bg-charcoal-800/80 font-semibold text-steel-200">
              <tr>
                {headerCells.map((h, hIdx) => (
                  <th key={`th-${hIdx}`} className="px-3.5 py-2.5">
                    {renderInlineText(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal-800 text-steel-300">
              {rows.map((row, rIdx) => (
                <tr key={`tr-${rIdx}`} className="hover:bg-charcoal-800/40 transition-colors">
                  {row.map((cell, cIdx) => (
                    <td key={`td-${rIdx}-${cIdx}`} className="px-3.5 py-2 whitespace-nowrap">
                      {renderInlineText(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    if (line.startsWith("#### ")) {
      elements.push(
        <h4 key={`h4-${blockKey++}`} className="mt-2.5 mb-1 text-sm font-semibold text-coral-300 tracking-tight">
          {renderInlineText(line.slice(5))}
        </h4>
      );
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      elements.push(
        <h3 key={`h3-${blockKey++}`} className="mt-3.5 mb-1.5 text-base font-bold text-ink tracking-tight">
          {renderInlineText(line.slice(4))}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      elements.push(
        <h2 key={`h2-${blockKey++}`} className="mt-4 mb-2 text-lg font-bold text-ink tracking-tight border-b border-charcoal-700/60 pb-1">
          {renderInlineText(line.slice(3))}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith("# ")) {
      elements.push(
        <h1 key={`h1-${blockKey++}`} className="mt-4 mb-2 text-xl font-extrabold text-ink tracking-tight border-b border-charcoal-700 pb-1.5">
          {renderInlineText(line.slice(2))}
        </h1>
      );
      i++;
      continue;
    }

    // Horizontal Rule: --- or ***
    if (/^(\-{3,}|\*{3,})$/.test(line.trim())) {
      elements.push(
        <hr key={`hr-${blockKey++}`} className="my-3 border-t border-charcoal-700/80" />
      );
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      elements.push(
        <blockquote
          key={`quote-${blockKey++}`}
          className="my-2 border-l-4 border-coral-500/80 bg-charcoal-800/40 px-3.5 py-2 text-xs italic text-steel-300 rounded-r-lg"
        >
          {renderInlineText(line.slice(2))}
        </blockquote>
      );
      i++;
      continue;
    }

    // Unordered List Items: - or * or •
    if (/^[\*\-•]\s+/.test(line.trim())) {
      const listItems = [];
      while (i < lines.length && /^[\*\-•]\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^[\*\-•]\s+/, "");
        listItems.push(itemText);
        i++;
      }
      elements.push(
        <ul key={`ul-${blockKey++}`} className="my-2 ml-4 list-disc space-y-1 text-sm text-steel-200">
          {listItems.map((item, lIdx) => (
            <li key={`li-${lIdx}`} className="leading-relaxed">
              {renderInlineText(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered List Items: 1. 2.
    if (/^\d+\.\s+/.test(line.trim())) {
      const numItems = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+\.\s+/, "");
        numItems.push(itemText);
        i++;
      }
      elements.push(
        <ol key={`ol-${blockKey++}`} className="my-2 ml-4 list-decimal space-y-1 text-sm text-steel-200">
          {numItems.map((item, lIdx) => (
            <li key={`oli-${lIdx}`} className="leading-relaxed">
              {renderInlineText(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Empty Line
    if (line.trim() === "") {
      i++;
      continue;
    }

    // Standard Paragraph
    elements.push(
      <p key={`p-${blockKey++}`} className="my-1.5 leading-relaxed text-sm text-steel-100">
        {renderInlineText(line)}
      </p>
    );
    i++;
  }

  return <div className={`space-y-1 text-ink ${className}`}>{elements}</div>;
}
