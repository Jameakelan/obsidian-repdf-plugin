// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addHighlight, deleteHighlight, getGlobalHighlights, setGlobalHighlights } from "../src/highlightStore";
import { observePdfViewer } from "../src/pdfUtils";

vi.mock("obsidian", () => ({
  App: class {},
  View: class {},
  Notice: class {}
}));

if (typeof HTMLElement !== "undefined" && !(HTMLElement.prototype as any).hasClass) {
  (HTMLElement.prototype as any).hasClass = function(cls: string) {
    return this.classList.contains(cls);
  };
}

function makePage(page: number, size = { width: 800, height: 1000 }): HTMLElement {
  const pageEl = document.createElement("div");
  pageEl.className = "page";
  pageEl.setAttribute("data-page-number", String(page));
  pageEl.getBoundingClientRect = () => ({
    left: 0,
    top: (page - 1) * 1100,
    width: size.width,
    height: size.height,
    right: size.width,
    bottom: (page - 1) * 1100 + size.height,
    x: 0,
    y: (page - 1) * 1100,
    toJSON: () => {}
  } as DOMRect);
  const textLayer = document.createElement("div");
  textLayer.className = "textLayer";
  const text = document.createElement("div");
  text.textContent = `Page ${page}`;
  textLayer.appendChild(text);
  pageEl.appendChild(textLayer);
  return pageEl;
}

function makeView(pageCount = 3) {
  const container = document.createElement("div");
  for (let page = 1; page <= pageCount; page++) {
    container.appendChild(makePage(page));
  }
  return { containerEl: container, repdfObserver: null };
}

function overlayFor(view: any, page: number): HTMLElement {
  return view.containerEl.querySelector(`.page[data-page-number="${page}"] .repdf-highlight-layer`) as HTMLElement;
}

describe("PDF overlay rendering across pages", () => {
  beforeEach(() => {
    setGlobalHighlights([]);
  });

  it("renders page 1 highlights into page 1 overlay layer", () => {
    const view = makeView();
    addHighlight({
      pdfPath: "paper.pdf",
      page: 1,
      text: "page one",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 1, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
    });

    observePdfViewer(view, getGlobalHighlights());

    expect(overlayFor(view, 1).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
  });

  it("renders page 2 highlights into page 2 overlay layer", () => {
    const view = makeView();
    addHighlight({
      pdfPath: "paper.pdf",
      page: 2,
      text: "page two",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 2, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
    });

    observePdfViewer(view, getGlobalHighlights());

    expect(overlayFor(view, 2).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
  });

  it("does not render page 2 highlights into page 1 overlay layer", () => {
    const view = makeView();
    addHighlight({
      pdfPath: "paper.pdf",
      page: 2,
      text: "page two",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 2, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
    });

    observePdfViewer(view, getGlobalHighlights());

    expect(overlayFor(view, 1).querySelectorAll(".repdf-highlight-rect").length).toBe(0);
  });

  it("renders highlights from multiple pages into their correct overlays", () => {
    const view = makeView();
    [1, 2, 3].forEach((page) => {
      addHighlight({
        pdfPath: "paper.pdf",
        page,
        text: `page ${page}`,
        color: "#FACC15",
        labels: {},
        rects: [{ page, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
      });
    });

    observePdfViewer(view, getGlobalHighlights());

    expect(overlayFor(view, 1).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
    expect(overlayFor(view, 2).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
    expect(overlayFor(view, 3).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
  });

  it("refreshes overlays for all pages after adding a page 2 highlight", () => {
    const view = makeView();
    observePdfViewer(view, getGlobalHighlights());
    expect(overlayFor(view, 2).querySelectorAll(".repdf-highlight-rect").length).toBe(0);

    addHighlight({
      pdfPath: "paper.pdf",
      page: 2,
      text: "page two",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 2, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
    });
    observePdfViewer(view, getGlobalHighlights());

    expect(overlayFor(view, 2).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
  });

  it("removes deleted page 2 highlight from page 2 overlay immediately", () => {
    const view = makeView();
    addHighlight({
      pdfPath: "paper.pdf",
      page: 1,
      text: "page one",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 1, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
    });
    const page2 = addHighlight({
      pdfPath: "paper.pdf",
      page: 2,
      text: "page two",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 2, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
    });
    observePdfViewer(view, getGlobalHighlights());

    deleteHighlight(page2.id);
    observePdfViewer(view, getGlobalHighlights());

    expect(overlayFor(view, 2).querySelectorAll(".repdf-highlight-rect").length).toBe(0);
    expect(overlayFor(view, 1).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
  });

  it("redraws stored rect highlights when page dimensions change after zoom", () => {
    const size = { width: 800, height: 1000 };
    const container = document.createElement("div");
    container.appendChild(makePage(1, size));
    const view = { containerEl: container, repdfObserver: null };
    addHighlight({
      pdfPath: "paper.pdf",
      page: 1,
      text: "page one",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 1, x: 0.25, y: 0.2, width: 0.2, height: 0.02 }]
    });

    observePdfViewer(view, getGlobalHighlights());
    let rect = overlayFor(view, 1).querySelector(".repdf-highlight-rect") as HTMLElement;
    expect(rect.style.left).toBe("200px");
    expect(rect.style.top).toBe("200px");

    size.width = 1000;
    size.height = 1250;
    observePdfViewer(view, getGlobalHighlights());

    rect = overlayFor(view, 1).querySelector(".repdf-highlight-rect") as HTMLElement;
    expect(rect.style.left).toBe("250px");
    expect(rect.style.top).toBe("250px");
  });

  it("recreates a missing overlay layer after PDF.js rebuilds page DOM during zoom", () => {
    const view = makeView(1);
    addHighlight({
      pdfPath: "paper.pdf",
      page: 1,
      text: "page one",
      color: "#FACC15",
      labels: {},
      rects: [{ page: 1, x: 0.1, y: 0.1, width: 0.2, height: 0.02 }]
    });

    observePdfViewer(view, getGlobalHighlights());
    overlayFor(view, 1).remove();
    observePdfViewer(view, getGlobalHighlights());

    expect(overlayFor(view, 1).querySelectorAll(".repdf-highlight-rect").length).toBe(1);
  });
});
