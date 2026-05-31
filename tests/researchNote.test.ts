// @vitest-environment jsdom
import { vi, beforeEach, describe, it, expect } from "vitest";
import {
  setGlobalHighlights,
  getGlobalHighlights,
  addHighlight,
  updateHighlight
} from "../src/highlightStore";

describe("Research Note Regression Tests", () => {
  beforeEach(() => {
    setGlobalHighlights([]);
  });

  it("saves a research note to the highlight store", () => {
    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors enable continuous health monitoring.",
      color: "#FACC15",
      labels: {}
    });

    // Update with research note
    updateHighlight(hl.id, {
      note: "Use this in introduction"
    });

    const updatedList = getGlobalHighlights();
    const updated = updatedList.find(h => h.id === hl.id);
    expect(updated).toBeDefined();
    expect(updated?.note).toBe("Use this in introduction");
  });

  it("restores saved research note when reopening the highlight editor", () => {
    const savedNote = "Important context note content";
    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors enable continuous health monitoring.",
      color: "#FACC15",
      labels: {},
      note: savedNote
    });

    // Simulate reopen / load into UI textarea
    const textarea = document.createElement("textarea");
    textarea.value = hl.note || "";

    expect(textarea.value).toBe(savedNote);
  });

  it("updates an existing research note without losing other highlight fields", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-31T10:00:00.000Z"));

    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 10,
      text: "Accelerometer and gyroscope signals.",
      color: "#60A5FA",
      labels: { chapter: "methodology" },
      note: "Old Note content"
    });

    const originalCreatedAt = hl.createdAt;
    const originalUpdatedAt = hl.updatedAt;

    // Advance time by 10 seconds
    vi.advanceTimersByTime(10000);

    updateHighlight(hl.id, {
      note: "Updated note content"
    });

    const updatedList = getGlobalHighlights();
    const updated = updatedList.find(h => h.id === hl.id);

    expect(updated).toBeDefined();
    expect(updated?.note).toBe("Updated note content");
    
    // Check that original fields are preserved
    expect(updated?.pdfPath).toBe("Papers/KOA/smartwatch-koa.pdf");
    expect(updated?.page).toBe(10);
    expect(updated?.text).toBe("Accelerometer and gyroscope signals.");
    expect(updated?.color).toBe("#60A5FA");
    expect(updated?.labels.chapter).toBe("methodology");
    expect(updated?.createdAt).toBe(originalCreatedAt);
    
    // Check updatedAt has changed
    expect(updated?.updatedAt).not.toBe(originalUpdatedAt);

    vi.useRealTimers();
  });

  it("updates research note for a page 2 highlight without losing page metadata", () => {
    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 2,
      text: "Page 2 highlight text",
      color: "#60A5FA",
      labels: { chapter: "introduction" },
      rects: [{ page: 2, x: 0.25, y: 0.2, width: 0.2, height: 0.02 }]
    });

    updateHighlight(hl.id, {
      note: "Updated page 2 note"
    });

    const updated = getGlobalHighlights().find(h => h.id === hl.id);
    expect(updated?.note).toBe("Updated page 2 note");
    expect(updated?.page).toBe(2);
    expect(updated?.rects).toEqual([{ page: 2, x: 0.25, y: 0.2, width: 0.2, height: 0.02 }]);
  });

  it("migrates legacy researchNote and annotationNote fields to note if present", () => {
    setGlobalHighlights([
      {
        id: "hl_legacy_1",
        pdfPath: "Papers/KOA/smartwatch-koa.pdf",
        page: 5,
        text: "Legacy text 1",
        color: "#FACC15",
        labels: {},
        researchNote: "legacy research note text"
      } as any,
      {
        id: "hl_legacy_2",
        pdfPath: "Papers/KOA/smartwatch-koa.pdf",
        page: 6,
        text: "Legacy text 2",
        color: "#FACC15",
        labels: {},
        annotationNote: "legacy annotation note text"
      } as any
    ]);

    const current = getGlobalHighlights();
    expect(current.length).toBe(2);

    const hl1 = current.find(h => h.id === "hl_legacy_1");
    expect(hl1).toBeDefined();
    expect(hl1?.note).toBe("legacy research note text");
    expect((hl1 as any).researchNote).toBeUndefined();

    const hl2 = current.find(h => h.id === "hl_legacy_2");
    expect(hl2).toBeDefined();
    expect(hl2?.note).toBe("legacy annotation note text");
    expect((hl2 as any).annotationNote).toBeUndefined();
  });
});
