import { PdfHighlight, PluginSettings, ExportFormat } from "./types";
import { getPdfBaseName } from "./pathUtils";

const chapterOrder = [
  "introduction",
  "literature_review",
  "theoretical_framework",
  "methodology",
  "dataset",
  "experiment",
  "results",
  "discussion",
  "limitation",
  "research_gap",
  "future_work",
  "conclusion"
];

function getChapterIndex(ch: string): number {
  const idx = chapterOrder.indexOf(ch.toLowerCase().trim());
  return idx === -1 ? 999 : idx;
}

function formatHeaderName(val: string): string {
  if (!val) return "";
  return val
    .split(/[_-]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Escapes markdown table special character '|' and strips newlines to prevent table breaking.
 */
export function escapeTableField(text: string): string {
  if (!text) return "";
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

/**
 * Formats highlights to Markdown according to the settings and export format.
 */
export function exportToMarkdown(
  highlights: PdfHighlight[],
  settings: PluginSettings,
  formatOverride?: ExportFormat
): string {
  const format = formatOverride || settings.defaultExportFormat;
  const pdfName = highlights.length > 0 ? getPdfBaseName(highlights[0].pdfPath) : "PDF";

  if (format === "bullet") {
    let output = `# Highlights from ${pdfName}.pdf\n\n`;
    for (const hl of highlights) {
      let line = `- ${hl.text}`;
      if (settings.includePageNumber) {
        line += ` [p. ${hl.page}]`;
      }
      if (settings.includeSourceLink) {
        line += ` [[${getPdfBaseName(hl.pdfPath)}.pdf#page=${hl.page}]]`;
      }
      if (settings.includeNotes && hl.note && hl.note.trim()) {
        line += `\n  - Note: ${hl.note.trim()}`;
      }
      output += line + "\n";
    }
    return output;
  }

  if (format === "bullet-with-labels") {
    let output = `# Highlights from ${pdfName}.pdf\n\n`;
    for (const hl of highlights) {
      const labelParts = Object.entries(hl.labels)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}:${v}`);
      const prefix = labelParts.length > 0 ? labelParts.join(" | ") + " | " : "";

      let line = `- ${prefix}${hl.text}`;
      if (settings.includePageNumber) {
        line += ` [p. ${hl.page}]`;
      }
      if (settings.includeSourceLink) {
        line += ` [[${getPdfBaseName(hl.pdfPath)}.pdf#page=${hl.page}]]`;
      }
      if (settings.includeNotes && hl.note && hl.note.trim()) {
        line += `\n  - Note: ${hl.note.trim()}`;
      }
      output += line + "\n";
    }
    return output;
  }

  if (format === "grouped-by-chapter") {
    let output = `# Extracted Highlights\n\n`;
    
    // Group highlights
    const groups: Record<string, PdfHighlight[]> = {};
    for (const hl of highlights) {
      const ch = hl.labels.chapter || "unassigned";
      if (!groups[ch]) {
        groups[ch] = [];
      }
      groups[ch].push(hl);
    }

    // Sort chapters by research writing order
    const sortedChapters = Object.keys(groups).sort((a, b) => {
      return getChapterIndex(a) - getChapterIndex(b);
    });

    for (const ch of sortedChapters) {
      const chHighlights = groups[ch].sort((a, b) => a.page - b.page);
      const chHeader = formatHeaderName(ch);
      output += `## ${chHeader}\n\n`;

      for (const hl of chHighlights) {
        let line = `- ${hl.text}`;
        if (settings.includePageNumber) {
          line += ` [p. ${hl.page}]`;
        }
        if (settings.includeSourceLink) {
          line += ` [[${getPdfBaseName(hl.pdfPath)}.pdf#page=${hl.page}]]`;
        }

        // Add sub-bullets for labels
        const labelParts = Object.entries(hl.labels)
          .sort(([a], [b]) => a.localeCompare(b));
        for (const [k, v] of labelParts) {
          if (k === "chapter") {
            line += `\n  - label: chapter:${v}`;
          } else {
            line += `\n  - ${k}:${v}`;
          }
        }

        if (settings.includeNotes && hl.note && hl.note.trim()) {
          line += `\n  - Note: ${hl.note.trim()}`;
        }
        output += line + "\n";
      }
      output += "\n";
    }
    return output.trim() + "\n";
  }

  if (format === "table") {
    let output = `| Chapter | Purpose | Page | Highlight | Note | Source |\n`;
    output += `|---|---|---:|---|---|---|\n`;

    // Sort by page order
    const sortedHighlights = [...highlights].sort((a, b) => a.page - b.page);

    for (const hl of sortedHighlights) {
      const ch = hl.labels.chapter ? formatHeaderName(hl.labels.chapter) : "";
      const purp = hl.labels.purpose ? formatHeaderName(hl.labels.purpose) : "";
      const pg = hl.page;
      const text = escapeTableField(hl.text);
      const note = settings.includeNotes && hl.note ? escapeTableField(hl.note) : "";
      const src = settings.includeSourceLink ? `[[${getPdfBaseName(hl.pdfPath)}.pdf#page=${hl.page}]]` : "";

      output += `| ${ch} | ${purp} | ${pg} | ${text} | ${note} | ${src} |\n`;
    }
    return output;
  }

  return "";
}

/**
 * Generates a template research note for the PDF file.
 */
export function generatePaperNoteTemplate(pdfPath: string): string {
  const pdfBase = getPdfBaseName(pdfPath);
  return `---
source_pdf: ${pdfPath}
status: reading
tags:
  - paper
  - research-note
---

# Paper Notes: ${pdfBase}

## Bibliographic Information

- Title:
- Authors:
- Year:
- DOI:
- Journal/Conference:

## Summary

## Objective

## Methodology

## Dataset

## Key Findings

## Limitations

## Research Gap

## Useful Quotes

## My Interpretation

## Extracted Highlights
`;
}
