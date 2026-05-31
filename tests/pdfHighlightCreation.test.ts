// @vitest-environment jsdom
import { vi, describe, it, expect, beforeEach } from "vitest";
import {
  setGlobalHighlights,
  getGlobalHighlights,
  addHighlight,
  subscribe
} from "../src/highlightStore";
import { observePdfViewer } from "../src/pdfUtils";

// Mock the obsidian package resolver
vi.mock("obsidian", () => {
  return {
    App: class {},
    View: class {
      getViewType() { return "pdf"; }
    },
    Notice: class {},
    TFile: class {}
  };
});

// Extend HTMLElement prototype with Obsidian specific DOM helpers for testing
if (typeof HTMLElement !== "undefined") {
  if (!(HTMLElement.prototype as any).createEl) {
    (HTMLElement.prototype as any).createEl = function(tagName: string, o?: any) {
      const el = document.createElement(tagName);
      if (o) {
        if (o.cls) el.className = o.cls;
        if (o.text) el.textContent = o.text;
        if (o.value) (el as any).value = o.value;
        if (o.placeholder) (el as any).placeholder = o.placeholder;
      }
      this.appendChild(el);
      return el;
    };
  }

  if (!(HTMLElement.prototype as any).hasClass) {
    (HTMLElement.prototype as any).hasClass = function(cls: string) {
      return this.classList.contains(cls);
    };
    (HTMLElement.prototype as any).addClass = function(cls: string) {
      this.classList.add(cls);
    };
    (HTMLElement.prototype as any).removeClass = function(cls: string) {
      this.classList.remove(cls);
    };
  }
}

// Mock browser layout APIs since JSDOM lacks a layout engine
if (typeof Range !== "undefined") {
  Range.prototype.getClientRects = function() {
    const start = this.startOffset;
    const end = this.endOffset;
    const len = end - start;
    const rect = {
      left: 10 + start * 8,
      top: 20,
      width: len * 8,
      height: 15,
      right: 10 + end * 8,
      bottom: 35,
      x: 10 + start * 8,
      y: 20,
      toJSON: () => {}
    };
    const list = [rect];
    (list as any).item = (i: number) => list[i];
    return list as any;
  };
}

if (typeof Element !== "undefined") {
  Element.prototype.getBoundingClientRect = function() {
    return {
      left: 0,
      top: 0,
      width: 800,
      height: 1000,
      right: 800,
      bottom: 1000,
      x: 0,
      y: 0,
      toJSON: () => {}
    };
  };
}

describe("Highlight Creation & Selection Tests", () => {
  beforeEach(() => {
    setGlobalHighlights([]);
  });

  it("creates a highlight from selected PDF text", () => {
    const mockPath = "Papers/KOA/smartwatch-koa.pdf";
    const mockPage = 5;
    const mockText = "Wearable sensors enable continuous monitoring";
    const mockColor = "#FACC15";
    const mockLabels = { chapter: "introduction" };

    const hl = addHighlight({
      pdfPath: mockPath,
      page: mockPage,
      text: mockText,
      color: mockColor,
      labels: mockLabels
    });

    const list = getGlobalHighlights();
    expect(list.length).toBe(1);
    expect(list[0].id).toBe(hl.id);
    expect(list[0].pdfPath).toBe(mockPath);
    expect(list[0].page).toBe(mockPage);
    expect(list[0].text).toBe(mockText);
    expect(list[0].color).toBe(mockColor);
    expect(list[0].labels).toEqual(mockLabels);
  });

  it("notifies subscribers after adding a highlight", () => {
    let callCount = 0;
    let receivedHighlights: any[] = [];

    const unsubscribe = subscribe((newList) => {
      callCount++;
      receivedHighlights = newList;
    });

    // Expect initial subscription trigger
    expect(callCount).toBe(1);

    addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors enable continuous monitoring",
      color: "#FACC15",
      labels: {}
    });

    // Expect another trigger after adding
    expect(callCount).toBe(2);
    expect(receivedHighlights.length).toBe(1);

    unsubscribe();
  });

  it("renders newly added highlight in the PDF overlay", () => {
    const pageEl = document.createElement("div");
    pageEl.className = "page";
    pageEl.setAttribute("data-page-number", "5");
    const container = document.createElement("div");
    container.appendChild(pageEl);

    const mockView = {
      containerEl: container,
      repdfObserver: null
    };

    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    (textLayer as any).createEl("div", { text: "Wearable sensors enable continuous monitoring" });

    // 1. Initial check (empty)
    observePdfViewer(mockView, getGlobalHighlights());
    let highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    expect(highlightLayer!.querySelectorAll(".repdf-highlight-rect").length).toBe(0);

    // 2. Add highlight
    addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors",
      color: "#FACC15",
      labels: {}
    });

    // 3. Render and check overlay
    observePdfViewer(mockView, getGlobalHighlights());
    highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    const rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    expect(rects.length).toBe(1);
  });
});
