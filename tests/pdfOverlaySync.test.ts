// @vitest-environment jsdom
import { vi, describe, it, expect, beforeEach } from "vitest";
import {
  setGlobalHighlights,
  deleteHighlight,
  addHighlight,
  subscribe,
  getGlobalHighlights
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

describe("Highlight Deletion / PDF Overlay Sync Regression Tests", () => {
  beforeEach(() => {
    setGlobalHighlights([]);
  });

  it("deletes a highlight from the store", () => {
    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors enable continuous health monitoring.",
      color: "#FACC15",
      labels: {}
    });

    expect(getGlobalHighlights().length).toBe(1);

    deleteHighlight(hl.id);

    expect(getGlobalHighlights().length).toBe(0);
  });

  it("notifies subscribers when a highlight is deleted", () => {
    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors enable continuous health monitoring.",
      color: "#FACC15",
      labels: {}
    });

    let called = 0;
    let currentHighlights: any[] = [];
    const unsubscribe = subscribe((newList) => {
      called++;
      currentHighlights = newList;
    });

    // Initial emit runs during subscribe
    expect(called).toBe(1);

    deleteHighlight(hl.id);

    // Runs again after delete
    expect(called).toBe(2);
    expect(currentHighlights.length).toBe(0);

    unsubscribe();
  });

  it("removes deleted highlight from active PDF overlay immediately", () => {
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
    (textLayer as any).createEl("div", { text: "Wearable sensors enable continuous health monitoring." });

    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors",
      color: "#FACC15",
      labels: {}
    });

    // 1. Initial render
    observePdfViewer(mockView, getGlobalHighlights());

    let highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    let rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    expect(rects.length).toBe(1);

    // 2. Delete and re-render immediately (simulating store subscriber)
    deleteHighlight(hl.id);
    observePdfViewer(mockView, getGlobalHighlights());

    highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    
    // The rect should be removed immediately from DOM
    expect(rects.length).toBe(0);
  });

  it("refreshes visible PDF highlights after delete without requiring restart", () => {
    const pageEl = document.createElement("div");
    pageEl.className = "page";
    pageEl.setAttribute("data-page-number", "5");
    const container = document.createElement("div");
    container.appendChild(pageEl);

    const mockView = {
      containerEl: container,
      repdfObserver: null,
      getViewType: () => "pdf",
      file: { path: "Papers/KOA/smartwatch-koa.pdf" }
    };

    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    (textLayer as any).createEl("div", { text: "Wearable sensors enable continuous health monitoring." });

    const hl = addHighlight({
      pdfPath: "Papers/KOA/smartwatch-koa.pdf",
      page: 5,
      text: "Wearable sensors",
      color: "#FACC15",
      labels: {}
    });

    // Set up a subscriber inside our test to simulate main.ts refresh loop
    const unsubscribe = subscribe((newList) => {
      const pageHighlights = newList.filter(h => h.pdfPath === "Papers/KOA/smartwatch-koa.pdf");
      observePdfViewer(mockView, pageHighlights);
    });

    // Check it highlighted initially
    let highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    expect(highlightLayer!.querySelectorAll(".repdf-highlight-rect").length).toBe(1);

    // Delete - subscriber fires observePdfViewer with [] automatically
    deleteHighlight(hl.id);

    // Verify highlight is immediately gone without restart
    highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    expect(highlightLayer!.querySelectorAll(".repdf-highlight-rect").length).toBe(0);

    unsubscribe();
  });
});
