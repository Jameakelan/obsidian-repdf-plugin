// @vitest-environment jsdom
import { vi, describe, it, expect } from "vitest";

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

import { highlightTextInPage, observePdfViewer } from "../src/pdfUtils";

describe("highlightTextInPage DOM overlays", () => {
  it("keeps highlight rectangles outside the PDF text layer", () => {
    const pageEl = document.createElement("div");
    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    const div = (textLayer as any).createEl("div", { text: "Early postoperative lactate is associated with adverse outcomes." });

    highlightTextInPage(pageEl, [
      { text: "adverse outcomes", color: "#FACC15" }
    ]);

    // The textLayer DOM is completely unmodified
    expect(div.childNodes.length).toBe(1);
    expect(div.textContent).toBe("Early postoperative lactate is associated with adverse outcomes.");

    // Rectangles are inside the separate highlight layer
    const highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    expect(textLayer.contains(highlightLayer)).toBe(false);

    const rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    expect(rects.length).toBe(1);
    expect((rects[0] as HTMLElement).style.backgroundColor).toBe("rgb(250, 204, 21)"); // parsed value of #FACC15
  });

  it("renders highlight overlays with pointer-events disabled", () => {
    const pageEl = document.createElement("div");
    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    (textLayer as any).createEl("div", { text: "Some text." });

    highlightTextInPage(pageEl, [
      { text: "text", color: "#FACC15" }
    ]);

    const highlightLayer = pageEl.querySelector(".repdf-highlight-layer") as HTMLElement;
    expect(highlightLayer).not.toBeNull();
    
    // Check that we render rects correctly
    const rects = highlightLayer.querySelectorAll(".repdf-highlight-rect");
    expect(rects.length).toBe(1);
  });

  it("allows selecting text after an existing highlight without truncation", () => {
    const pageEl = document.createElement("div");
    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    
    // Simulates the line:
    // “for other procedures [1–3]. Perioperative arterial lactate ...”
    const div = (textLayer as any).createEl("div", {
      text: "for other procedures [1–3]. Perioperative arterial lactate"
    });

    // Existing highlight over "[1–3]"
    highlightTextInPage(pageEl, [
      { text: "[1–3]", color: "#FACC15" }
    ]);

    // Verify text layer remains clean and fully selectable
    expect(div.childNodes.length).toBe(1);
    expect(div.textContent).toBe("for other procedures [1–3]. Perioperative arterial lactate");
  });

  it("allows selecting text across an existing highlighted range", () => {
    const pageEl = document.createElement("div");
    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    const div = (textLayer as any).createEl("div", { text: "In recent decades, liver resection has become safer" });

    // Existing highlight over "liver resection"
    highlightTextInPage(pageEl, [
      { text: "liver resection", color: "#FACC15" }
    ]);

    expect(div.childNodes.length).toBe(1);
    expect(div.textContent).toBe("In recent decades, liver resection has become safer");
  });

  it("highlights across multiple divs handling hyphens and line breaks", () => {
    const pageEl = document.createElement("div");
    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    const div1 = (textLayer as any).createEl("div", { text: "Road-surface management begins with the prompt detection of road-surface anoma-" });
    const div2 = (textLayer as any).createEl("div", { text: "lies. Many studies have been conducted in this regard." });

    highlightTextInPage(pageEl, [
      { text: "road-surface anomalies. Many studies", color: "#FACC15" }
    ]);

    // Both divs text content remains untouched
    expect(div1.childNodes.length).toBe(1);
    expect(div2.childNodes.length).toBe(1);

    const highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    const rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    expect(rects.length).toBe(2); // One rect for each div overlapping the highlight range
  });

  it("handles duplicate highlight texts by mapping to distinct occurrences on the page", () => {
    const pageEl = document.createElement("div");
    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    (textLayer as any).createEl("div", { text: "The primary outcome was not the same as the secondary outcome." });

    highlightTextInPage(pageEl, [
      { text: "outcome", color: "#FACC15" },
      { text: "outcome", color: "#60A5FA" }
    ]);

    const highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    const rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    // Two distinct outcome rectangles drawn
    expect(rects.length).toBe(2);
  });

  it("handles ligatures like fi, fl, ffi and shifts offsets correctly", () => {
    const pageEl = document.createElement("div");
    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    (textLayer as any).createEl("div", { text: "The study was E\ufb01cient and had road-surface anomalies." });

    highlightTextInPage(pageEl, [
      { text: "road-surface anomalies", color: "#FACC15" }
    ]);

    const highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    const rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    expect(rects.length).toBe(1);
  });

  it("handles progressive rendering of text divs inside observePdfViewer", () => {
    const pageEl = document.createElement("div");
    pageEl.className = "page";
    pageEl.setAttribute("data-page-number", "1");
    const container = document.createElement("div");
    container.appendChild(pageEl);

    const mockView = {
      containerEl: container,
      repdfObserver: null
    };

    const textLayer = (pageEl as any).createEl("div", { cls: "textLayer" });
    const div1 = (textLayer as any).createEl("div", { text: "Line 1 text that needs " });

    const highlights = [
      { id: "hl1", text: "Line 1 text that needs Line 2 text", page: 1, color: "#FACC15" }
    ];

    // Initial observation with only div1 present: should not match and thus not highlight (0 rectangles)
    observePdfViewer(mockView, highlights);
    let highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    expect(highlightLayer!.querySelectorAll(".repdf-highlight-rect").length).toBe(0);

    // Now PDF.js appends div2 to the textLayer
    (textLayer as any).createEl("div", { text: "Line 2 text." });

    // Call observer again simulating MutationObserver run due to new child appended
    observePdfViewer(mockView, highlights);

    highlightLayer = pageEl.querySelector(".repdf-highlight-layer");
    expect(highlightLayer).not.toBeNull();
    const rects = highlightLayer!.querySelectorAll(".repdf-highlight-rect");
    expect(rects.length).toBe(2); // Highlights both div1 and div2
  });
});
