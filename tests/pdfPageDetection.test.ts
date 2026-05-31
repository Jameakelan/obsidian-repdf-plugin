// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { detectPageFromSelection } from "../src/pdfUtils";

vi.mock("obsidian", () => ({
  App: class {},
  View: class {},
  Notice: class {}
}));

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => {}
  } as DOMRect;
}

function makePage(page: number, bounds: DOMRect): HTMLElement {
  const el = document.createElement("div");
  el.className = "repdf-page";
  el.setAttribute("data-page-number", String(page));
  el.getBoundingClientRect = () => bounds;
  return el;
}

function mockSelection(rects: DOMRect[]) {
  vi.spyOn(window, "getSelection").mockReturnValue({
    rangeCount: 1,
    toString: () => "selected text",
    anchorNode: document.body,
    getRangeAt: () => ({
      getClientRects: () => rects
    })
  } as any);
}

describe("PDF page detection", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("detects page 1 when selection rect intersects page 1", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    mockSelection([rect(100, 200, 120, 20)]);

    expect(detectPageFromSelection(container)).toMatchObject({ page: 1 });
  });

  it("detects page 2 when selection rect intersects page 2", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    container.appendChild(makePage(2, rect(0, 1100, 800, 1000)));
    mockSelection([rect(100, 1250, 120, 20)]);

    expect(detectPageFromSelection(container)).toMatchObject({ page: 2 });
  });

  it("detects page 3 when selection rect intersects page 3", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    container.appendChild(makePage(2, rect(0, 1100, 800, 1000)));
    container.appendChild(makePage(3, rect(0, 2200, 800, 1000)));
    mockSelection([rect(100, 2300, 120, 20)]);

    expect(detectPageFromSelection(container)).toMatchObject({ page: 3 });
  });

  it("does not default page 2 selections to page 1", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    container.appendChild(makePage(2, rect(0, 1100, 800, 1000)));
    mockSelection([rect(250, 1500, 120, 20)]);

    const result = detectPageFromSelection(container);
    expect(result).toMatchObject({ page: 2 });
    expect(result).not.toMatchObject({ page: 1 });
  });

  it("chooses the page with the largest intersection area", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    container.appendChild(makePage(2, rect(0, 900, 800, 1000)));
    mockSelection([rect(100, 920, 120, 120)]);

    expect(detectPageFromSelection(container)).toMatchObject({ page: 2 });
  });

  it("rejects multi-page selection when rects belong to multiple pages", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    container.appendChild(makePage(2, rect(0, 1100, 800, 1000)));
    mockSelection([
      rect(100, 200, 120, 20),
      rect(100, 1250, 120, 20)
    ]);

    expect(detectPageFromSelection(container)).toEqual({ error: "multi-page-selection" });
  });
});
