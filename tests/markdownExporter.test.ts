import { describe, it, expect } from "vitest";
import { exportToMarkdown, escapeTableField, generatePaperNoteTemplate } from "../src/markdownExporter";
import { PdfHighlight, PluginSettings } from "../src/types";

const sampleHighlights: PdfHighlight[] = [
  {
    id: "hl_001",
    pdfPath: "Papers/KOA/smartwatch-koa.pdf",
    page: 5,
    text: "Wearable sensors enable continuous health monitoring.",
    color: "#FACC15",
    labels: {
      chapter: "introduction",
      purpose: "evidence",
      topic: "wearable-monitoring"
    },
    note: "Use this in the background section.",
    createdAt: "2026-05-31T10:00:00Z",
    updatedAt: "2026-05-31T10:00:00Z"
  },
  {
    id: "hl_002",
    pdfPath: "Papers/KOA/smartwatch-koa.pdf",
    page: 8,
    text: "The study used accelerometer and gyroscope signals.",
    color: "#60A5FA",
    labels: {
      chapter: "methodology",
      purpose: "definition"
    },
    note: "Use this in the sensor setup section.",
    createdAt: "2026-05-31T10:05:00Z",
    updatedAt: "2026-05-31T10:05:00Z"
  },
  {
    id: "hl_003",
    pdfPath: "Papers/KOA/smartwatch-koa.pdf",
    page: 12,
    text: "Existing studies rarely combine context awareness with explainable AI.",
    color: "#991B1B",
    labels: {
      chapter: "research_gap",
      purpose: "gap"
    },
    note: "Important for PhD research gap.",
    createdAt: "2026-05-31T10:10:00Z",
    updatedAt: "2026-05-31T10:10:00Z"
  }
];

const mockSettings: PluginSettings = {
  defaultHighlightColor: "#FACC15",
  defaultExportFormat: "bullet",
  defaultExportFolder: "",
  exportBesidePdfByDefault: true,
  filenameTemplate: "{{pdfName}}-highlights.md",
  includePageNumber: true,
  includeNotes: true,
  includeSourceLink: true,
  groupBy: "none",
  labelPresets: [],
  conflictBehavior: "ask",
  compactMode: false,
  showAdvancedOptionsByDefault: false
};

describe("Markdown Exporter", () => {
  it("exports simple bullet lists with page numbers", () => {
    const res = exportToMarkdown(sampleHighlights, mockSettings, "bullet");
    expect(res).toContain("- Wearable sensors enable continuous health monitoring. [p. 5]");
    expect(res).toContain("- The study used accelerometer and gyroscope signals. [p. 8]");
  });

  it("exports highlights from page 1 and page 2", () => {
    const res = exportToMarkdown([
      { ...sampleHighlights[0], page: 1, text: "Page one highlight" },
      { ...sampleHighlights[1], page: 2, text: "Page two highlight" }
    ], mockSettings, "bullet");

    expect(res).toContain("[p. 1]");
    expect(res).toContain("[p. 2]");
  });

  it("exports correct page numbers for page 2 and page 3 highlights", () => {
    const res = exportToMarkdown([
      { ...sampleHighlights[0], page: 2, text: "Page two highlight" },
      { ...sampleHighlights[1], page: 3, text: "Page three highlight" }
    ], mockSettings, "bullet");

    expect(res).toContain("Page two highlight [p. 2]");
    expect(res).toContain("Page three highlight [p. 3]");
  });

  it("exports bullet lists with key:value labels alphabetically sorted", () => {
    const res = exportToMarkdown(sampleHighlights, mockSettings, "bullet-with-labels");
    expect(res).toContain("- chapter:introduction | purpose:evidence | topic:wearable-monitoring | Wearable sensors enable continuous health monitoring. [p. 5]");
  });

  it("exports grouped-by-chapter and formats headings logically", () => {
    const res = exportToMarkdown(sampleHighlights, mockSettings, "grouped-by-chapter");
    expect(res).toContain("## Introduction");
    expect(res).toContain("## Methodology");
    expect(res).toContain("## Research Gap");
  });

  it("groups exported highlights by chapter across all pages", () => {
    const res = exportToMarkdown([
      { ...sampleHighlights[0], page: 1, text: "Intro page one" },
      { ...sampleHighlights[0], id: "hl_page_2", page: 2, text: "Intro page two" }
    ], mockSettings, "grouped-by-chapter");

    expect(res).toContain("## Introduction");
    expect(res).toContain("Intro page one [p. 1]");
    expect(res).toContain("Intro page two [p. 2]");
  });

  it("includes notes in sub-bullets when settings allow", () => {
    const res = exportToMarkdown(sampleHighlights, mockSettings, "bullet");
    expect(res).toContain("- Note: Use this in the background section.");
  });

  it("exports research notes from page 2 highlights", () => {
    const res = exportToMarkdown([
      { ...sampleHighlights[0], page: 2, note: "Page two research note" }
    ], mockSettings, "bullet");

    expect(res).toContain("[p. 2]");
    expect(res).toContain("- Note: Page two research note");
  });

  it("excludes notes in output when setting is disabled", () => {
    const disabledNotes = { ...mockSettings, includeNotes: false };
    const res = exportToMarkdown(sampleHighlights, disabledNotes, "bullet");
    expect(res).not.toContain("- Note:");
  });

  it("includes source links when settings allow", () => {
    const res = exportToMarkdown(sampleHighlights, mockSettings, "bullet");
    expect(res).toContain("[[smartwatch-koa.pdf#page=5]]");
  });

  it("exports literature review tables with standard headers", () => {
    const res = exportToMarkdown(sampleHighlights, mockSettings, "table");
    expect(res).toContain("| Chapter | Purpose | Page | Highlight | Note | Source |");
    expect(res).toContain("|---|---|---:|---|---|---|");
    expect(res).toContain("| Introduction | Evidence | 5 | Wearable sensors enable continuous health monitoring. | Use this in the background section. | [[smartwatch-koa.pdf#page=5]] |");
  });

  it("escapes table pipes correctly", () => {
    const input = "Accuracy | interpretability trade-off";
    expect(escapeTableField(input)).toBe("Accuracy \\| interpretability trade-off");
  });

  it("generates paper research note templates correctly", () => {
    const res = generatePaperNoteTemplate("Papers/KOA/smartwatch-koa.pdf");
    expect(res).toContain("source_pdf: Papers/KOA/smartwatch-koa.pdf");
    expect(res).toContain("# Paper Notes: smartwatch-koa");
    expect(res).toContain("## Methodology");
  });
});
