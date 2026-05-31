import { ItemView, WorkspaceLeaf, Notice } from "obsidian";
import { PdfHighlight, PluginSettings } from "./types";
import { filterHighlights, deleteHighlight, updateHighlight, subscribe, setGlobalHighlights } from "./highlightStore";
import { createChip } from "./ui";
import { getPdfBaseName } from "./pathUtils";

export const VIEW_TYPE_HIGHLIGHT_MANAGER = "repdf-highlight-manager";

export class HighlightManagerView extends ItemView {
  private settings: PluginSettings = {} as any;
  private highlights: PdfHighlight[] = [];
  private unsubscribeStore: (() => void) | null = null;
  private plugin: any;

  // Search & Filter state
  private searchQuery: string = "";
  private selectedPdf: string = "";
  private selectedChapter: string = "";
  private selectedPurpose: string = "";
  private selectedColor: string = "";

  constructor(leaf: WorkspaceLeaf) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_HIGHLIGHT_MANAGER;
  }

  getDisplayText(): string {
    return "RePDF Highlight Manager";
  }

  getIcon(): string {
    return "book-open";
  }

  /**
   * Initializes state and sets up references.
   */
  init(plugin: any) {
    this.plugin = plugin;
    this.settings = plugin.settings;
  }

  async onOpen() {
    this.unsubscribeStore = subscribe((newHighlights) => {
      this.highlights = newHighlights;
      const listContainer = this.contentEl.querySelector("#repdf-highlights-list-container") as HTMLElement;
      if (listContainer) {
        this.renderList(listContainer);
      } else {
        this.render();
      }
    });
    this.render();
  }

  async onClose() {
    if (this.unsubscribeStore) {
      this.unsubscribeStore();
      this.unsubscribeStore = null;
    }
    const { contentEl } = this;
    contentEl.empty();
  }

  /**
   * Main render function that handles rendering the filtering area and the list of highlights.
   */
  render() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("repdf-manager-container");

    const headerContainer = contentEl.createEl("div");
    headerContainer.setAttribute("style", "display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;");

    headerContainer.createEl("h1", { text: "RePDF Highlight Manager", cls: "repdf-title" });

    const refreshBtn = headerContainer.createEl("button", {
      cls: "repdf-btn repdf-btn-secondary repdf-btn-sm",
      text: "Refresh"
    });
    refreshBtn.setAttribute("title", "Refresh notes");
    refreshBtn.setAttribute("id", "repdf-refresh-btn");

    refreshBtn.addEventListener("click", async () => {
      let hasUnsavedChanges = false;
      const textareas = this.contentEl.querySelectorAll(".repdf-textarea") as NodeListOf<HTMLTextAreaElement>;
      textareas.forEach((ta) => {
        const card = ta.closest(".repdf-card");
        if (card) {
          const hlId = card.getAttribute("data-highlight-id");
          const hl = this.highlights.find(h => h.id === hlId);
          if (hl && ta.value !== (hl.note || "")) {
            hasUnsavedChanges = true;
          }
        }
      });

      if (hasUnsavedChanges) {
        if (!confirm("You have unsaved note edits. Are you sure you want to refresh and discard them?")) {
          return;
        }
      }

      if (this.plugin) {
        await this.plugin.loadPluginData();
        setGlobalHighlights(this.plugin.highlights);
        this.plugin.refreshPdfHighlights();
      }
      
      new Notice("RePDF notes refreshed");
    });

    contentEl.createEl("p", { text: "Browse, search, edit notes, and manage all your research extracts.", cls: "repdf-subtitle" });

    // 1. Search Bar
    const searchBar = contentEl.createEl("div", { cls: "repdf-search-bar" });
    const searchInput = searchBar.createEl("input", {
      type: "text",
      cls: "repdf-input",
      value: this.searchQuery,
      placeholder: "Search selections, notes, or labels..."
    });
    searchInput.addEventListener("input", (e: any) => {
      this.searchQuery = e.target.value;
      const listContainer = this.contentEl.querySelector("#repdf-highlights-list-container") as HTMLElement;
      if (listContainer) {
        this.renderList(listContainer);
      }
    });

    // 2. Filters Row
    const filtersRow = contentEl.createEl("div", { cls: "repdf-filters-row" });

    // Filter PDFs
    const pdfs = Array.from(new Set(this.highlights.map(h => h.pdfPath)));
    const pdfSelect = filtersRow.createEl("select", { cls: "repdf-select" });
    pdfSelect.setAttribute("style", "flex: 1; min-width: 120px;");
    pdfSelect.createEl("option", { value: "", text: "All PDFs" });
    pdfs.forEach(p => {
      const opt = pdfSelect.createEl("option", { value: p, text: getPdfBaseName(p) });
      if (p === this.selectedPdf) opt.selected = true;
    });
    pdfSelect.addEventListener("change", (e: any) => {
      this.selectedPdf = e.target.value;
      const listContainer = this.contentEl.querySelector("#repdf-highlights-list-container") as HTMLElement;
      if (listContainer) {
        this.renderList(listContainer);
      }
    });

    // Filter Chapters
    const chapters = Array.from(new Set(this.highlights.map(h => h.labels.chapter).filter(Boolean)));
    const chapterSelect = filtersRow.createEl("select", { cls: "repdf-select" });
    chapterSelect.setAttribute("style", "flex: 1; min-width: 120px;");
    chapterSelect.createEl("option", { value: "", text: "All Chapters" });
    chapters.forEach(ch => {
      const opt = chapterSelect.createEl("option", { value: ch, text: formatLabelName(ch) });
      if (ch === this.selectedChapter) opt.selected = true;
    });
    chapterSelect.addEventListener("change", (e: any) => {
      this.selectedChapter = e.target.value;
      const listContainer = this.contentEl.querySelector("#repdf-highlights-list-container") as HTMLElement;
      if (listContainer) {
        this.renderList(listContainer);
      }
    });

    // Filter Purposes
    const purposes = Array.from(new Set(this.highlights.map(h => h.labels.purpose).filter(Boolean)));
    const purposeSelect = filtersRow.createEl("select", { cls: "repdf-select" });
    purposeSelect.setAttribute("style", "flex: 1; min-width: 120px;");
    purposeSelect.createEl("option", { value: "", text: "All Purposes" });
    purposes.forEach(p => {
      const opt = purposeSelect.createEl("option", { value: p, text: formatLabelName(p) });
      if (p === this.selectedPurpose) opt.selected = true;
    });
    purposeSelect.addEventListener("change", (e: any) => {
      this.selectedPurpose = e.target.value;
      const listContainer = this.contentEl.querySelector("#repdf-highlights-list-container") as HTMLElement;
      if (listContainer) {
        this.renderList(listContainer);
      }
    });

    // Filter Colors
    const colors = Array.from(new Set(this.highlights.map(h => h.color)));
    const colorSelect = filtersRow.createEl("select", { cls: "repdf-select" });
    colorSelect.setAttribute("style", "flex: 1; min-width: 120px;");
    colorSelect.createEl("option", { value: "", text: "All Colors" });
    colors.forEach(c => {
      const opt = colorSelect.createEl("option", { value: c, text: c });
      if (c === this.selectedColor) opt.selected = true;
    });
    colorSelect.addEventListener("change", (e: any) => {
      this.selectedColor = e.target.value;
      const listContainer = this.contentEl.querySelector("#repdf-highlights-list-container") as HTMLElement;
      if (listContainer) {
        this.renderList(listContainer);
      }
    });

    // 3. Highlight List Container
    const listContainer = contentEl.createEl("div");
    listContainer.id = "repdf-highlights-list-container";
    this.renderList(listContainer);
  }

  /**
   * Renders the filtered highlights list.
   */
  renderList(containerEl?: HTMLElement) {
    const listContainer = containerEl || this.contentEl.querySelector("#repdf-highlights-list-container") as HTMLElement;
    if (!listContainer) return;
    listContainer.empty();

    // Apply PDF filtering first
    let filtered = [...this.highlights];
    if (this.selectedPdf) {
      filtered = filtered.filter(h => h.pdfPath === this.selectedPdf);
    }

    // Apply store filtering query
    filtered = filterHighlights(filtered, {
      chapter: this.selectedChapter ? [this.selectedChapter] : undefined,
      purpose: this.selectedPurpose ? [this.selectedPurpose] : undefined,
      color: this.selectedColor ? [this.selectedColor] : undefined,
      searchQuery: this.searchQuery
    });

    if (filtered.length === 0) {
      const emptyMsg = listContainer.createEl("p", {
        text: "No highlights match your search criteria."
      });
      emptyMsg.setAttribute("style", "text-align: center; color: var(--text-muted); margin-top: 40px;");
      return;
    }

    // Render cards
    filtered.forEach((hl) => {
      const card = listContainer.createEl("div", { cls: "repdf-card" });

      // Card Header
      const header = card.createEl("div", { cls: "repdf-card-header" });
      const baseName = getPdfBaseName(hl.pdfPath);
      
      const sourceLink = header.createEl("a", {
        cls: "repdf-card-source",
        text: `${baseName}.pdf (p. ${hl.page})`,
        href: "#"
      });
      
      sourceLink.addEventListener("click", (e) => {
        e.preventDefault();
        // Native Obsidian PDF page open link
        this.app.workspace.openLinkText(`${hl.pdfPath}#page=${hl.page}`, "", true);
      });

      // Actions row (delete)
      const actions = header.createEl("div");
      actions.setAttribute("style", "display: flex; gap: 8px;");
      const delBtn = actions.createEl("button", {
        cls: "repdf-btn repdf-btn-secondary repdf-btn-sm",
        text: "Delete"
      });
      delBtn.addEventListener("click", async () => {
        if (confirm("Are you sure you want to delete this highlight?")) {
          deleteHighlight(hl.id);
        }
      });

      // Selected Text content
      const textBlock = card.createEl("blockquote", {
        cls: "repdf-card-text",
        text: hl.text
      });
      textBlock.style.borderLeftColor = hl.color;

      card.setAttribute("data-highlight-id", hl.id);

      // Note Field (Inline Editable)
      const noteLabel = card.createEl("div", { cls: "repdf-label", text: "Research Note" });
      const noteContainer = card.createEl("div");
      noteContainer.setAttribute("style", "display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;");

      const noteInput = noteContainer.createEl("textarea", {
        cls: "repdf-textarea",
        placeholder: "Write down notes in context..."
      });
      noteInput.value = hl.note || "";
      noteInput.setAttribute("style", "font-size: 0.85rem; margin-bottom: 0;");

      const noteActions = noteContainer.createEl("div");
      noteActions.setAttribute("style", "display: flex; justify-content: flex-end; gap: 8px;");

      const saveNoteBtn = noteActions.createEl("button", {
        cls: "repdf-btn repdf-btn-primary repdf-btn-sm",
        text: "Save Note"
      });

      saveNoteBtn.addEventListener("click", async () => {
        const val = noteInput.value.trim();
        updateHighlight(hl.id, {
          note: val ? val : undefined
        });
        new Notice("RePDF: Note saved.");
      });

      // Tag chips row
      const tagsContainer = card.createEl("div", { cls: "repdf-card-tags" });
      
      // Render Label chips
      Object.entries(hl.labels).forEach(([k, v]) => {
        const preset = this.settings.labelPresets.find(p => p.key === k && p.value === v);
        const color = preset ? preset.color : "#94A3B8";
        createChip(tagsContainer, `${k}:${v}`, color);
      });
    });
  }
}

function formatLabelName(val: string): string {
  if (!val) return "";
  return val
    .split(/[_-]/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
