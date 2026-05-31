// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addHighlight, getGlobalHighlights, setGlobalHighlights, subscribe } from "../src/highlightStore";

vi.mock("obsidian", () => ({
  App: class {},
  View: class {},
  Notice: class {}
}));

describe("PDF highlight creation across pages", () => {
  beforeEach(() => {
    setGlobalHighlights([]);
  });

  it("creates a highlight on page 1", () => {
    const hl = addHighlight({
      pdfPath: "paper.pdf",
      page: 1,
      text: "page one",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 1, x: 0.1, y: 0.2, width: 0.2, height: 0.02 }]
    });

    expect(hl.page).toBe(1);
    expect(hl.rects?.[0].page).toBe(1);
  });

  it("creates a highlight on page 2", () => {
    const hl = addHighlight({
      pdfPath: "paper.pdf",
      page: 2,
      text: "page two",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 2, x: 0.1, y: 0.2, width: 0.2, height: 0.02 }]
    });

    expect(hl.page).toBe(2);
    expect(hl.rects?.[0].page).toBe(2);
  });

  it("creates a highlight on page 3", () => {
    const hl = addHighlight({
      pdfPath: "paper.pdf",
      page: 3,
      text: "page three",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 3, x: 0.1, y: 0.2, width: 0.2, height: 0.02 }]
    });

    expect(hl.page).toBe(3);
    expect(hl.rects?.[0].page).toBe(3);
  });

  it("saves selected text and note for highlights created on page 2", () => {
    const hl = addHighlight({
      pdfPath: "paper.pdf",
      page: 2,
      text: "selected page two text",
      color: "#60A5FA",
      labels: { chapter: "introduction" },
      note: "page two note",
      rects: [{ page: 2, x: 0.1, y: 0.2, width: 0.2, height: 0.02 }]
    });

    expect(hl.text).toBe("selected page two text");
    expect(hl.note).toBe("page two note");
    expect(hl.labels).toEqual({ chapter: "introduction" });
    expect(hl.page).toBe(2);
  });

  it("notifies subscribers after creating a highlight on page 2", () => {
    const seen: number[] = [];
    const unsubscribe = subscribe((highlights) => {
      seen.push(highlights.length);
    });

    addHighlight({
      pdfPath: "paper.pdf",
      page: 2,
      text: "page two",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 2, x: 0.1, y: 0.2, width: 0.2, height: 0.02 }]
    });

    expect(seen).toEqual([0, 1]);
    expect(getGlobalHighlights()[0].page).toBe(2);
    unsubscribe();
  });
});
