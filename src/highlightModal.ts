import { App, Modal } from "obsidian";
import { PdfHighlight, PdfHighlightRect, PluginSettings } from "./types";
import { setupProgressiveDisclosure } from "./ui";

export class HighlightModal extends Modal {
  private pdfPath: string;
  private page: number;
  private selectedText: string;
  private selectionRects: PdfHighlightRect[];
  private settings: PluginSettings;
  private onSave: (highlight: Omit<PdfHighlight, "id" | "createdAt" | "updatedAt">) => void;

  private selectedPresetId: string = "";
  private selectedColor: string = "";
  private noteText: string = "";

  constructor(
    app: App,
    pdfPath: string,
    page: number,
    selectedText: string,
    selectionRects: PdfHighlightRect[],
    settings: PluginSettings,
    onSave: (highlight: Omit<PdfHighlight, "id" | "createdAt" | "updatedAt">) => void
  ) {
    super(app);
    this.pdfPath = pdfPath;
    this.page = page;
    this.selectedText = selectedText;
    this.selectionRects = selectionRects;
    this.settings = settings;
    this.onSave = onSave;

    // Default to the first preset in the setting list
    if (this.settings.labelPresets.length > 0) {
      this.selectedPresetId = this.settings.labelPresets[0].id;
      this.selectedColor = this.settings.labelPresets[0].color;
    } else {
      this.selectedColor = this.settings.defaultHighlightColor;
    }
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("repdf-modal-container");

    contentEl.createEl("h2", { text: "Add PDF Highlight", cls: "repdf-title" });
    
    const filename = this.pdfPath.split("/").pop() || "";
    contentEl.createEl("p", { 
      text: `p. ${this.page} • ${filename}`, 
      cls: "repdf-subtitle" 
    });

    // Selection Text quote card
    const quoteEl = contentEl.createEl("div", { cls: "repdf-card-text", text: this.selectedText });
    quoteEl.style.maxHeight = "100px";
    quoteEl.style.overflowY = "auto";
    quoteEl.style.marginBottom = "20px";

    // 1. Label Preset Dropdown
    const presetGroup = contentEl.createEl("div", { cls: "repdf-input-group" });
    presetGroup.createEl("label", { text: "Label Preset", cls: "repdf-label" });
    
    const selectEl = presetGroup.createEl("select", { cls: "repdf-select" });
    this.settings.labelPresets.forEach((preset) => {
      const option = selectEl.createEl("option", {
        value: preset.id,
        text: `${preset.key}:${preset.value} (${preset.label})`
      });
      if (preset.id === this.selectedPresetId) {
        option.selected = true;
      }
    });

    // 2. Highlight Color Selection
    const colorGroup = contentEl.createEl("div", { cls: "repdf-input-group" });
    colorGroup.createEl("label", { text: "Highlight Color", cls: "repdf-label" });
    
    const colorPickContainer = colorGroup.createEl("div");
    colorPickContainer.setAttribute("style", "display: flex; gap: 10px; align-items: center;");

    const colorPickerInput = colorPickContainer.createEl("input", {
      type: "color",
      value: this.selectedColor
    });
    colorPickerInput.setAttribute("style", "width: 48px; height: 32px; border: none; border-radius: var(--repdf-radius-sm); padding: 0; cursor: pointer;");

    // Sync color on dropdown change
    selectEl.addEventListener("change", (e: any) => {
      const presetId = e.target.value;
      this.selectedPresetId = presetId;
      const preset = this.settings.labelPresets.find((p) => p.id === presetId);
      if (preset) {
        this.selectedColor = preset.color;
        colorPickerInput.value = preset.color;
      }
    });

    colorPickerInput.addEventListener("input", (e: any) => {
      this.selectedColor = e.target.value;
    });

    // 3. Optional note field
    const noteGroup = contentEl.createEl("div", { cls: "repdf-input-group" });
    noteGroup.createEl("label", { text: "Note (Optional)", cls: "repdf-label" });
    const noteTextarea = noteGroup.createEl("textarea", {
      cls: "repdf-textarea",
      placeholder: "Write down your interpretation or context..."
    });
    noteTextarea.addEventListener("input", (e: any) => {
      this.noteText = e.target.value;
    });

    // 4. Progressive Disclosure (More options)
    const triggerEl = contentEl.createEl("div", { text: "More options", cls: "repdf-disclosure-trigger" });
    const disclosureContent = contentEl.createEl("div", { cls: "repdf-disclosure-content" });
    contentEl.appendChild(triggerEl);
    contentEl.appendChild(disclosureContent);

    const topicGroup = disclosureContent.createEl("div", { cls: "repdf-input-group" });
    topicGroup.setAttribute("style", "margin-top: 12px;");
    topicGroup.createEl("label", { text: "Custom Topic Tag", cls: "repdf-label" });
    const topicInput = topicGroup.createEl("input", {
      type: "text",
      cls: "repdf-input",
      placeholder: "e.g. smartwatch-monitoring"
    });

    setupProgressiveDisclosure(triggerEl, disclosureContent);

    // 5. Button groups
    const btnGroup = contentEl.createEl("div", { cls: "repdf-btn-group" });

    const cancelBtn = btnGroup.createEl("button", {
      cls: "repdf-btn repdf-btn-secondary",
      text: "Cancel"
    });
    cancelBtn.addEventListener("click", () => this.close());

    const saveBtn = btnGroup.createEl("button", {
      cls: "repdf-btn repdf-btn-primary",
      text: "Save Highlight"
    });

    saveBtn.addEventListener("click", () => {
      // Collect tags
      const labels: Record<string, string> = {};
      const activePreset = this.settings.labelPresets.find((p) => p.id === this.selectedPresetId);
      
      if (activePreset) {
        labels[activePreset.key] = activePreset.value;
      }

      // Read topic label if provided
      const customTopic = topicInput.value.trim().toLowerCase();
      if (customTopic) {
        labels["topic"] = customTopic;
      }

      this.onSave({
        pdfPath: this.pdfPath,
        page: this.page,
        text: this.selectedText,
        color: this.selectedColor,
        labels,
        note: this.noteText.trim() ? this.noteText.trim() : undefined,
        rects: this.selectionRects.length > 0 ? this.selectionRects : undefined
      });
      this.close();
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}
