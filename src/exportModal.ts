import { App, Modal } from "obsidian";
import { PdfHighlight, PluginSettings, ExportFormat, ExportConflictBehavior } from "./types";
import { getPdfFolderPath, applyFilenameTemplate } from "./pathUtils";
import { setupProgressiveDisclosure, createChip } from "./ui";

export class ExportModal extends Modal {
  private pdfPath: string;
  private highlights: PdfHighlight[];
  private settings: PluginSettings;
  private onExport: (
    outputPath: string,
    format: ExportFormat,
    conflict: ExportConflictBehavior,
    filteredHighlights: PdfHighlight[]
  ) => void;

  private format: ExportFormat;
  private conflict: ExportConflictBehavior;
  private outputFileName: string = "";
  private outputFolder: string = "";
  private pageFrom: string = "";
  private pageTo: string = "";

  private selectedChapters: Set<string> = new Set();
  private selectedPurposes: Set<string> = new Set();

  constructor(
    app: App,
    pdfPath: string,
    highlights: PdfHighlight[],
    settings: PluginSettings,
    onExport: (
      outputPath: string,
      format: ExportFormat,
      conflict: ExportConflictBehavior,
      filteredHighlights: PdfHighlight[]
    ) => void
  ) {
    super(app);
    this.pdfPath = pdfPath;
    this.highlights = highlights;
    this.settings = settings;
    this.onExport = onExport;

    this.format = this.settings.defaultExportFormat;
    this.conflict = this.settings.conflictBehavior;

    // Build defaults
    this.outputFileName = applyFilenameTemplate(pdfPath, this.settings.filenameTemplate);
    if (this.settings.exportBesidePdfByDefault) {
      this.outputFolder = getPdfFolderPath(pdfPath);
    } else {
      this.outputFolder = this.settings.defaultExportFolder || getPdfFolderPath(pdfPath);
    }
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("repdf-modal-container");

    contentEl.createEl("h2", { text: "Export Highlights", cls: "repdf-title" });
    contentEl.createEl("p", { 
      text: `Extracting ${this.highlights.length} notes from this PDF`, 
      cls: "repdf-subtitle" 
    });

    // 1. Output Folder Input
    const folderGroup = contentEl.createEl("div", { cls: "repdf-input-group" });
    folderGroup.createEl("label", { text: "Destination Folder", cls: "repdf-label" });
    const folderInput = folderGroup.createEl("input", {
      type: "text",
      cls: "repdf-input",
      value: this.outputFolder,
      placeholder: "e.g. Papers/KOA"
    });
    folderInput.addEventListener("input", (e: any) => {
      this.outputFolder = e.target.value;
    });

    // 2. Output File Name Input
    const fileGroup = contentEl.createEl("div", { cls: "repdf-input-group" });
    fileGroup.createEl("label", { text: "File Name", cls: "repdf-label" });
    const fileInput = fileGroup.createEl("input", {
      type: "text",
      cls: "repdf-input",
      value: this.outputFileName,
      placeholder: "e.g. smartwatch-koa-highlights.md"
    });
    fileInput.addEventListener("input", (e: any) => {
      this.outputFileName = e.target.value;
    });

    // 3. Format Selector
    const formatGroup = contentEl.createEl("div", { cls: "repdf-input-group" });
    formatGroup.createEl("label", { text: "Format Type", cls: "repdf-label" });
    const formatSelect = formatGroup.createEl("select", { cls: "repdf-select" });
    
    const formats: { value: ExportFormat; label: string }[] = [
      { value: "bullet", label: "Simple Bullet List" },
      { value: "bullet-with-labels", label: "Bullet List with Labels" },
      { value: "grouped-by-chapter", label: "Grouped by Chapter Notes" },
      { value: "table", label: "Literature Review Table" }
    ];
    formats.forEach((f) => {
      const opt = formatSelect.createEl("option", { value: f.value, text: f.label });
      if (f.value === this.format) opt.selected = true;
    });
    formatSelect.addEventListener("change", (e: any) => {
      this.format = e.target.value;
    });

    // 4. Overwrite Behavior Selector
    const conflictGroup = contentEl.createEl("div", { cls: "repdf-input-group" });
    conflictGroup.createEl("label", { text: "File Conflict Behavior", cls: "repdf-label" });
    const conflictSelect = conflictGroup.createEl("select", { cls: "repdf-select" });
    
    const behaviors: { value: ExportConflictBehavior; label: string }[] = [
      { value: "ask", label: "Ask every time" },
      { value: "overwrite", label: "Overwrite file" },
      { value: "append", label: "Append to file" },
      { value: "new-version", label: "Create new version (-1, -2)" }
    ];
    behaviors.forEach((b) => {
      const opt = conflictSelect.createEl("option", { value: b.value, text: b.label });
      if (b.value === this.conflict) opt.selected = true;
    });
    conflictSelect.addEventListener("change", (e: any) => {
      this.conflict = e.target.value;
    });

    // 5. Progressive Disclosure Filter Pane
    const filterTrigger = contentEl.createEl("div", { text: "Filter options", cls: "repdf-disclosure-trigger" });
    const filterContent = contentEl.createEl("div", { cls: "repdf-disclosure-content" });
    contentEl.appendChild(filterTrigger);
    contentEl.appendChild(filterContent);

    // Page Ranges
    const rangeGroup = filterContent.createEl("div");
    rangeGroup.setAttribute("style", "display: flex; gap: 10px; margin-top: 12px; margin-bottom: 12px;");
    const fromCol = rangeGroup.createEl("div");
    fromCol.setAttribute("style", "flex: 1;");
    fromCol.createEl("label", { text: "Page From", cls: "repdf-label" });
    const fromInput = fromCol.createEl("input", { type: "number", cls: "repdf-input", placeholder: "Min" });
    fromInput.addEventListener("input", (e: any) => { this.pageFrom = e.target.value; });

    const toCol = rangeGroup.createEl("div");
    toCol.setAttribute("style", "flex: 1;");
    toCol.createEl("label", { text: "Page To", cls: "repdf-label" });
    const toInput = toCol.createEl("input", { type: "number", cls: "repdf-input", placeholder: "Max" });
    toInput.addEventListener("input", (e: any) => { this.pageTo = e.target.value; });

    // Chapter filters
    const chapters = Array.from(
      new Set(this.highlights.map((hl) => hl.labels.chapter).filter(Boolean))
    ) as string[];
    
    if (chapters.length > 0) {
      const filterChaptersLabel = filterContent.createEl("label", { text: "Filter Chapters", cls: "repdf-label" });
      filterChaptersLabel.setAttribute("style", "margin-top: 10px;");
      const chipContainer = filterContent.createEl("div");
      chipContainer.setAttribute("style", "display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;");

      chapters.forEach((ch) => {
        const preset = this.settings.labelPresets.find((p) => p.key === "chapter" && p.value === ch);
        const color = preset ? preset.color : "#94A3B8";
        const chip = createChip(chipContainer, ch, color);
        chip.style.opacity = "0.5";

        chip.addEventListener("click", () => {
          if (this.selectedChapters.has(ch)) {
            this.selectedChapters.delete(ch);
            chip.style.opacity = "0.5";
          } else {
            this.selectedChapters.add(ch);
            chip.style.opacity = "1";
          }
        });
      });
    }

    // Purpose filters
    const purposes = Array.from(
      new Set(this.highlights.map((hl) => hl.labels.purpose).filter(Boolean))
    ) as string[];
    
    if (purposes.length > 0) {
      filterContent.createEl("label", { text: "Filter Purposes", cls: "repdf-label" });
      const chipContainer = filterContent.createEl("div");
      chipContainer.setAttribute("style", "display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;");

      purposes.forEach((p) => {
        const preset = this.settings.labelPresets.find((pr) => pr.key === "purpose" && pr.value === p);
        const color = preset ? preset.color : "#94A3B8";
        const chip = createChip(chipContainer, p, color);
        chip.style.opacity = "0.5";

        chip.addEventListener("click", () => {
          if (this.selectedPurposes.has(p)) {
            this.selectedPurposes.delete(p);
            chip.style.opacity = "0.5";
          } else {
            this.selectedPurposes.add(p);
            chip.style.opacity = "1";
          }
        });
      });
    }

    setupProgressiveDisclosure(filterTrigger, filterContent);

    // 6. Action Button Controls
    const btnGroup = contentEl.createEl("div", { cls: "repdf-btn-group" });

    const cancelBtn = btnGroup.createEl("button", {
      cls: "repdf-btn repdf-btn-secondary",
      text: "Cancel"
    });
    cancelBtn.addEventListener("click", () => this.close());

    const exportBtn = btnGroup.createEl("button", {
      cls: "repdf-btn repdf-btn-primary",
      text: "Export Notes"
    });

    exportBtn.addEventListener("click", () => {
      const folder = this.outputFolder.trim().replace(/\/+$/, "");
      const file = this.outputFileName.trim();
      const resolvedPath = folder ? `${folder}/${file}` : file;

      // Filter highlights locally
      let filtered = [...this.highlights];
      
      if (this.selectedChapters.size > 0) {
        filtered = filtered.filter((hl) => hl.labels.chapter && this.selectedChapters.has(hl.labels.chapter));
      }

      if (this.selectedPurposes.size > 0) {
        filtered = filtered.filter((hl) => hl.labels.purpose && this.selectedPurposes.has(hl.labels.purpose));
      }

      if (this.pageFrom) {
        const from = parseInt(this.pageFrom, 10);
        if (!isNaN(from)) filtered = filtered.filter((hl) => hl.page >= from);
      }

      if (this.pageTo) {
        const to = parseInt(this.pageTo, 10);
        if (!isNaN(to)) filtered = filtered.filter((hl) => hl.page <= to);
      }

      this.onExport(resolvedPath, this.format, this.conflict, filtered);
      this.close();
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}
