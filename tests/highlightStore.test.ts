import { beforeEach, describe, it, expect } from "vitest";
import {
  setGlobalHighlights,
  getGlobalHighlights,
  subscribe,
  addHighlight,
  updateHighlight,
  deleteHighlight,
  getHighlightsByPdf,
  filterHighlights
} from "../src/highlightStore";
import { PdfHighlight } from "../src/types";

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

describe("Highlight Store", () => {
  beforeEach(() => {
    // Reset global highlights state
    setGlobalHighlights(JSON.parse(JSON.stringify(sampleHighlights)));
  });

  it("adds a highlight successfully", () => {
    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 15,
      text: "New findings on physical activity.",
      color: "#4ADE80",
      labels: { chapter: "results" }
    });

    const globalList = getGlobalHighlights();
    expect(globalList.length).toBe(4);
    expect(hl.id).toBeDefined();
    expect(hl.text).toBe("New findings on physical activity.");
    expect(hl.createdAt).toBeDefined();
    expect(hl.updatedAt).toBeDefined();
  });

  it("updates highlight note and changes updatedAt", async () => {
    const original = sampleHighlights[0];
    
    // Perform update
    updateHighlight(original.id, {
      note: "Updated note text"
    });

    const globalList = getGlobalHighlights();
    const updated = globalList.find(hl => hl.id === original.id);
    expect(updated?.note).toBe("Updated note text");
    expect(updated?.updatedAt).not.toBe(original.updatedAt);
  });

  it("deletes a highlight successfully", () => {
    deleteHighlight("hl_002");
    
    const globalList = getGlobalHighlights();
    expect(globalList.length).toBe(2);
    expect(globalList.find(hl => hl.id === "hl_002")).toBeUndefined();
  });

  it("filters highlights by PDF path", () => {
    const listWithOther = [
      ...sampleHighlights,
      {
        id: "hl_other",
        pdfPath: "OtherPaper.pdf",
        page: 1,
        text: "Some text",
        color: "#CCCCCC",
        labels: {},
        createdAt: "2026-05-31T10:00:00Z"
      }
    ];
    setGlobalHighlights(listWithOther);

    const res = getHighlightsByPdf("Papers/KOA/smartwatch-koa.pdf");
    expect(res.length).toBe(3);
    expect(res.every(hl => hl.pdfPath === "Papers/KOA/smartwatch-koa.pdf")).toBe(true);
  });

  it("filters highlights by chapter", () => {
    const res = filterHighlights(sampleHighlights, { chapter: ["introduction"] });
    expect(res.length).toBe(1);
    expect(res[0].id).toBe("hl_001");
  });

  it("filters highlights by purpose", () => {
    const res = filterHighlights(sampleHighlights, { purpose: ["evidence"] });
    expect(res.length).toBe(1);
    expect(res[0].id).toBe("hl_001");
  });

  it("filters highlights by color", () => {
    const res = filterHighlights(sampleHighlights, { color: ["#FACC15"] });
    expect(res.length).toBe(1);
    expect(res[0].id).toBe("hl_001");
  });

  it("filters highlights by page range", () => {
    const res = filterHighlights(sampleHighlights, { pageFrom: 6, pageTo: 12 });
    expect(res.length).toBe(2);
    expect(res.map(h => h.id)).toContain("hl_002");
    expect(res.map(h => h.id)).toContain("hl_003");
  });

  it("filters highlights by search query", () => {
    const res = filterHighlights(sampleHighlights, { searchQuery: "accelerometer" });
    expect(res.length).toBe(1);
    expect(res[0].id).toBe("hl_002");
  });

  it("preserves multi-label data structure after save and reload simulation", () => {
    const original = sampleHighlights[0];
    const serialized = JSON.stringify(original);
    const deserialized: PdfHighlight = JSON.parse(serialized);

    expect(deserialized.labels.chapter).toBe("introduction");
    expect(deserialized.labels.purpose).toBe("evidence");
    expect(deserialized.labels.topic).toBe("wearable-monitoring");
  });
});
