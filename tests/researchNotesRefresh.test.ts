// @vitest-environment jsdom
import { vi, describe, it, expect, beforeEach } from "vitest";
import { HighlightManagerView } from "../src/highlightManagerView";
import { setGlobalHighlights } from "../src/highlightStore";

// Mock the obsidian package resolver
vi.mock("obsidian", () => {
  return {
    App: class {},
    View: class {
      getViewType() { return "pdf"; }
    },
    Notice: class {},
    TFile: class {},
    ItemView: class {
      containerEl: HTMLElement;
      contentEl: HTMLElement;
      app: any;
      constructor(public leaf: any) {
        this.containerEl = document.createElement("div");
        this.contentEl = document.createElement("div");
        this.containerEl.appendChild(this.contentEl);
        this.app = {};
      }
    }
  };
});

// Extend HTMLElement prototype with Obsidian specific DOM helpers for testing
if (typeof HTMLElement !== "undefined") {
  if (!(HTMLElement.prototype as any).empty) {
    (HTMLElement.prototype as any).empty = function() {
      this.innerHTML = "";
    };
  }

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

  if (!(HTMLElement.prototype as any).createSpan) {
    (HTMLElement.prototype as any).createSpan = function(o?: any) {
      const el = document.createElement("span");
      if (o) {
        if (o.cls) el.className = o.cls;
        if (o.text) el.textContent = o.text;
      }
      this.appendChild(el);
      return el;
    };
  }

  if (!(HTMLElement.prototype as any).createDiv) {
    (HTMLElement.prototype as any).createDiv = function(o?: any) {
      const el = document.createElement("div");
      if (o) {
        if (o.cls) el.className = o.cls;
        if (o.text) el.textContent = o.text;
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

describe("Research Notes Refresh Tests", () => {
  let mockPlugin: any;

  beforeEach(() => {
    setGlobalHighlights([]);
    
    mockPlugin = {
      settings: {
        labelPresets: [
          { id: "preset1", key: "chapter", value: "introduction", label: "Introduction", color: "#FACC15" }
        ],
        defaultHighlightColor: "#FACC15"
      },
      highlights: [],
      loadPluginData: vi.fn().mockImplementation(async function(this: any) {
        this.highlights = [
          {
            id: "hl_refreshed_1",
            pdfPath: "Papers/KOA/smartwatch-koa.pdf",
            page: 5,
            text: "Refreshed highlight text",
            color: "#FACC15",
            labels: { chapter: "introduction" },
            note: "Refreshed note text"
          }
        ];
      }),
      refreshPdfHighlights: vi.fn()
    };
  });

  it("refreshes research highlight notes from the latest store data", async () => {
    const leaf = {};
    const view = new HighlightManagerView(leaf as any);
    view.init(mockPlugin);
    
    await view.onOpen();

    expect(view.contentEl.querySelectorAll(".repdf-card").length).toBe(0);

    const refreshBtn = view.contentEl.querySelector("#repdf-refresh-btn") as HTMLButtonElement;
    expect(refreshBtn).not.toBeNull();

    refreshBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(mockPlugin.loadPluginData).toHaveBeenCalled();
    expect(view.contentEl.querySelectorAll(".repdf-card").length).toBe(1);
    
    const noteTextarea = view.contentEl.querySelector(".repdf-textarea") as HTMLTextAreaElement;
    expect(noteTextarea.value).toBe("Refreshed note text");

    await view.onClose();
  });

  it("shows page 2 highlights in Research Highlight Notes", async () => {
    mockPlugin.loadPluginData = vi.fn().mockImplementation(async function(this: any) {
      this.highlights = [
        {
          id: "hl_page_2",
          pdfPath: "Papers/KOA/smartwatch-koa.pdf",
          page: 2,
          text: "Page 2 highlight text",
          color: "#FACC15",
          labels: { chapter: "introduction" },
          note: "Page 2 note"
        }
      ];
    });

    const view = new HighlightManagerView({} as any);
    view.init(mockPlugin);
    await view.onOpen();

    const refreshBtn = view.contentEl.querySelector("#repdf-refresh-btn") as HTMLButtonElement;
    refreshBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(view.contentEl.textContent).toContain("Page 2 highlight text");
    expect(view.contentEl.textContent).toContain("(p. 2)");
    expect((view.contentEl.querySelector(".repdf-textarea") as HTMLTextAreaElement).value).toBe("Page 2 note");

    await view.onClose();
  });

  it("does not duplicate notes when refresh is clicked multiple times", async () => {
    const leaf = {};
    const view = new HighlightManagerView(leaf as any);
    view.init(mockPlugin);
    await view.onOpen();

    const refreshBtn = view.contentEl.querySelector("#repdf-refresh-btn") as HTMLButtonElement;
    
    refreshBtn.click();
    await new Promise((r) => setTimeout(r, 50));
    refreshBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(view.contentEl.querySelectorAll(".repdf-card").length).toBe(1);

    await view.onClose();
  });

  it("refresh button reloads highlights from all pages", async () => {
    mockPlugin.loadPluginData = vi.fn().mockImplementation(async function(this: any) {
      this.highlights = [
        { id: "hl_1", pdfPath: "paper.pdf", page: 1, text: "Page 1", color: "#FACC15", labels: {}, note: "" },
        { id: "hl_2", pdfPath: "paper.pdf", page: 2, text: "Page 2", color: "#FACC15", labels: {}, note: "" }
      ];
    });

    const view = new HighlightManagerView({} as any);
    view.init(mockPlugin);
    await view.onOpen();

    const refreshBtn = view.contentEl.querySelector("#repdf-refresh-btn") as HTMLButtonElement;
    refreshBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(view.contentEl.querySelectorAll(".repdf-card").length).toBe(2);
    expect(view.contentEl.textContent).toContain("(p. 1)");
    expect(view.contentEl.textContent).toContain("(p. 2)");

    await view.onClose();
  });

  it("refresh button does not duplicate highlights from page 2", async () => {
    mockPlugin.loadPluginData = vi.fn().mockImplementation(async function(this: any) {
      this.highlights = [
        { id: "hl_2", pdfPath: "paper.pdf", page: 2, text: "Page 2", color: "#FACC15", labels: {}, note: "" }
      ];
    });

    const view = new HighlightManagerView({} as any);
    view.init(mockPlugin);
    await view.onOpen();

    const refreshBtn = view.contentEl.querySelector("#repdf-refresh-btn") as HTMLButtonElement;
    refreshBtn.click();
    await new Promise((r) => setTimeout(r, 50));
    refreshBtn.click();
    await new Promise((r) => setTimeout(r, 50));

    expect(view.contentEl.querySelectorAll(".repdf-card").length).toBe(1);
    expect(view.contentEl.textContent?.match(/Page 2/g)?.length).toBe(1);

    await view.onClose();
  });

  it("shows refresh button in the research notes panel", async () => {
    const leaf = {};
    const view = new HighlightManagerView(leaf as any);
    view.init(mockPlugin);
    await view.onOpen();

    const refreshBtn = view.contentEl.querySelector("#repdf-refresh-btn") as HTMLButtonElement;
    expect(refreshBtn).not.toBeNull();
    expect(refreshBtn.textContent).toBe("Refresh");
    expect(refreshBtn.getAttribute("title")).toBe("Refresh notes");

    await view.onClose();
  });
});
