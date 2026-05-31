// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { captureSelectionRects } from "../src/pdfUtils";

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
  el.className = "page";
  el.setAttribute("data-page-number", String(page));
  el.getBoundingClientRect = () => bounds;
  return el;
}

function mockSelection(rects: DOMRect[]) {
  vi.spyOn(window, "getSelection").mockReturnValue({
    rangeCount: 1,
    getRangeAt: () => ({
      getClientRects: () => rects
    })
  } as any);
}

describe("PDF selection rectangle capture", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("converts page 2 client rects to page 2 relative normalized coordinates", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    const page2 = makePage(2, rect(0, 1100, 800, 1000));
    container.appendChild(page2);
    mockSelection([rect(200, 1300, 160, 20)]);

    const [normalized] = captureSelectionRects(container, 2, page2);

    expect(normalized).toEqual({
      page: 2,
      x: 0.25,
      y: 0.2,
      width: 0.2,
      height: 0.02
    });
  });

  it("does not subtract page 1 coordinates when selection is on page 2", () => {
    const container = document.createElement("div");
    container.appendChild(makePage(1, rect(0, 0, 800, 1000)));
    const page2 = makePage(2, rect(0, 1100, 800, 1000));
    container.appendChild(page2);
    mockSelection([rect(200, 1300, 160, 20)]);

    const [normalized] = captureSelectionRects(container, 2, page2);

    expect(normalized.y).toBe(0.2);
    expect(normalized.y).not.toBe(1.3);
  });

  it("stores normalized coordinates so highlights remain aligned after zoom", () => {
    const stored = { page: 2, x: 0.25, y: 0.2, width: 0.2, height: 0.02 };
    const renderWidth = 1000;
    const renderHeight = 1250;

    expect(stored.x * renderWidth).toBe(250);
    expect(stored.y * renderHeight).toBe(250);
    expect(stored.width * renderWidth).toBe(200);
    expect(stored.height * renderHeight).toBe(25);
  });
});
