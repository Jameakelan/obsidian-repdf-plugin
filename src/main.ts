import { Plugin, PluginSettingTab, App, Setting, Notice, WorkspaceLeaf, Modal, TFile } from "obsidian";
import { PluginSettings, PdfHighlight, ExportFormat, ExportConflictBehavior } from "./types";
import { getMergedSettings, DEFAULT_SETTINGS, resetLabelPresetsToDefault } from "./settings";
import { HighlightModal } from "./highlightModal";
import { ExportModal } from "./exportModal";
import { HighlightManagerView, VIEW_TYPE_HIGHLIGHT_MANAGER } from "./highlightManagerView";
import { exportToMarkdown, generatePaperNoteTemplate } from "./markdownExporter";
import { resolveExportPath, getIncrementedPath, buildDefaultExportPath } from "./pathUtils";
import { getActivePdfPath, getPdfSelection, observePdfViewer } from "./pdfUtils";
import { addHighlight, getHighlightsByPdf, setGlobalHighlights, subscribe } from "./highlightStore";
import { addPreset, deletePreset } from "./labelPresetStore";

interface SavedData {
  settings: PluginSettings;
  highlights: PdfHighlight[];
}

export default class RePdfPlugin extends Plugin {
  settings: PluginSettings = {} as any;
  highlights: PdfHighlight[] = [];
  private unsubscribeStore: (() => void) | null = null;

  async onload() {
    await this.loadPluginData();
    // Initialize the global store with loaded highlights before subscribing
    setGlobalHighlights(this.highlights);

    // Register custom leaf view
    this.registerView(
      VIEW_TYPE_HIGHLIGHT_MANAGER,
      (leaf) => new HighlightManagerView(leaf)
    );

    // Subscribe to store updates to auto-save and refresh overlays
    this.unsubscribeStore = subscribe(async (newHighlights) => {
      this.highlights = newHighlights;
      await this.saveData({
        settings: this.settings,
        highlights: this.highlights
      });
      this.refreshPdfHighlights();
    });

    // Register Settings Tab
    this.addSettingTab(new RePdfSettingTab(this.app, this));

    // Register Commands
    this.registerCommands();

    // Register selection listeners
    this.registerDomEvent(document, "mouseup", (e) => this.handleSelection(e));

    // Register events to add action buttons and render overlays
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        this.addPdfHeaderButtons();
        this.refreshPdfHighlights();
        this.setupSelectionListeners();
      })
    );
    this.registerEvent(
      this.app.workspace.on("file-open", () => {
        this.addPdfHeaderButtons();
        this.refreshPdfHighlights();
        this.setupSelectionListeners();
      })
    );

    this.app.workspace.onLayoutReady(() => {
      this.addPdfHeaderButtons();
      this.refreshPdfHighlights();
      this.setupSelectionListeners();
    });
  }

  onunload() {
    if (this.unsubscribeStore) {
      this.unsubscribeStore();
    }
  }

  setupSelectionListeners() {
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (view.getViewType() === "pdf") {
        const iframe = view.containerEl.querySelector("iframe");
        if (iframe && iframe.contentWindow) {
          try {
            if (!(iframe as any).repdfSelectionListenerAdded) {
              (iframe as any).repdfSelectionListenerAdded = true;
              this.registerDomEvent(iframe.contentWindow, "mouseup", (e) => this.handleSelection(e));
            }
          } catch (err) {
            // Ignore cross-origin errors (in Obsidian this shouldn't happen)
          }
        }
      }
    });
  }

  handleSelection(e?: MouseEvent) {
    if (document.querySelector(".repdf-modal-container")) {
      return;
    }

    setTimeout(() => {
      const pdfPath = getActivePdfPath(this.app);
      if (!pdfPath) return;

      const selection = getPdfSelection(this.app);
      if (!selection || !selection.text) return;

      const modal = new HighlightModal(
        this.app,
        pdfPath,
        selection.page,
        selection.text,
        selection.rects,
        this.settings,
        async (newHighlight) => {
          addHighlight(newHighlight);
          new Notice("RePDF: Highlight saved.");
        }
      );
      modal.open();
    }, 150);
  }

  async loadPluginData() {
    const data = (await this.loadData()) as SavedData | null;
    if (data) {
      this.settings = getMergedSettings(data.settings);
      this.highlights = data.highlights || [];
    } else {
      this.settings = getMergedSettings(null);
      this.highlights = [];
    }
  }

  async savePluginData() {
    await this.saveData({
      settings: this.settings,
      highlights: this.highlights
    });

    // Trigger overlay updates on active PDF views
    this.refreshPdfHighlights();

    // Refresh any open Highlight Manager views
    this.app.workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_MANAGER).forEach((leaf) => {
      if (leaf.view instanceof HighlightManagerView) {
        leaf.view.init(this);
        leaf.view.render();
      }
    });
  }

  registerCommands() {
    // 1. Save selected PDF text as highlight
    this.addCommand({
      id: "save-pdf-highlight",
      name: "Save selected PDF text as highlight",
      callback: () => {
        const pdfPath = getActivePdfPath(this.app);
        if (!pdfPath) {
          new Notice("RePDF: No active PDF document found.");
          return;
        }

        const selection = getPdfSelection(this.app);
        if (!selection || !selection.text) {
          new Notice("RePDF: Please select text in the PDF document first.");
          return;
        }

        const modal = new HighlightModal(
          this.app,
          pdfPath,
          selection.page,
          selection.text,
          selection.rects,
          this.settings,
          async (newHighlight) => {
            addHighlight(newHighlight);
            new Notice("RePDF: Highlight saved.");
          }
        );
        modal.open();
      }
    });

    // 2. Export current PDF highlights to Markdown
    this.addCommand({
      id: "export-pdf-highlights",
      name: "Export current PDF highlights to Markdown",
      callback: () => {
        const pdfPath = getActivePdfPath(this.app);
        if (!pdfPath) {
          new Notice("RePDF: No active PDF document found.");
          return;
        }

        const pdfHighlights = getHighlightsByPdf(pdfPath);
        if (pdfHighlights.length === 0) {
          new Notice("RePDF: No saved highlights found for this PDF.");
          return;
        }

        const modal = new ExportModal(
          this.app,
          pdfPath,
          pdfHighlights,
          this.settings,
          (outputPath, format, conflict, filtered) => {
            this.performExport(pdfPath, outputPath, format, conflict, filtered);
          }
        );
        modal.open();
      }
    });

    // 3. Export highlights by chapter
    this.addCommand({
      id: "export-highlights-by-chapter",
      name: "Export highlights by chapter",
      callback: () => {
        const pdfPath = getActivePdfPath(this.app);
        if (!pdfPath) {
          new Notice("RePDF: No active PDF document found.");
          return;
        }
        const pdfHighlights = getHighlightsByPdf(pdfPath);
        if (pdfHighlights.length === 0) {
          new Notice("RePDF: No highlights found for this PDF.");
          return;
        }
        const defaultPath = buildDefaultExportPath(pdfPath, this.settings.filenameTemplate);
        this.performExport(pdfPath, defaultPath, "grouped-by-chapter", this.settings.conflictBehavior, pdfHighlights);
      }
    });

    // 4. Export highlights as literature review table
    this.addCommand({
      id: "export-highlights-as-table",
      name: "Export highlights as literature review table",
      callback: () => {
        const pdfPath = getActivePdfPath(this.app);
        if (!pdfPath) {
          new Notice("RePDF: No active PDF document found.");
          return;
        }
        const pdfHighlights = getHighlightsByPdf(pdfPath);
        if (pdfHighlights.length === 0) {
          new Notice("RePDF: No highlights found for this PDF.");
          return;
        }
        const defaultPath = buildDefaultExportPath(pdfPath, this.settings.filenameTemplate);
        this.performExport(pdfPath, defaultPath, "table", this.settings.conflictBehavior, pdfHighlights);
      }
    });

    // 5. Create research note from current PDF
    this.addCommand({
      id: "create-research-note",
      name: "Create research note from current PDF",
      callback: async () => {
        const pdfPath = getActivePdfPath(this.app);
        if (!pdfPath) {
          new Notice("RePDF: No active PDF document found.");
          return;
        }

        const defaultNotePath = buildDefaultExportPath(pdfPath, "{{pdfName}}-notes.md");
        const templateContent = generatePaperNoteTemplate(pdfPath);

        await this.writeMarkdownFile(defaultNotePath, templateContent, this.settings.conflictBehavior);
      }
    });

    // 6. Open highlight manager
    this.addCommand({
      id: "open-highlight-manager",
      name: "Open highlight manager",
      callback: () => this.activateManagerView()
    });

    // 7. Manage label presets
    this.addCommand({
      id: "manage-label-presets",
      name: "Manage label presets",
      callback: () => {
        // Open setting tab and scroll
        (this.app as any).setting.open();
        (this.app as any).setting.openTabById(this.manifest.id);
      }
    });

    // 8. Open export settings
    this.addCommand({
      id: "open-export-settings",
      name: "Open export settings",
      callback: () => {
        (this.app as any).setting.open();
        (this.app as any).setting.openTabById(this.manifest.id);
      }
    });
  }

  async activateManagerView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_HIGHLIGHT_MANAGER)[0];
    
    if (!leaf) {
      const rightLeaf = workspace.getRightLeaf(false);
      if (rightLeaf) {
        leaf = rightLeaf;
        await leaf.setViewState({ type: VIEW_TYPE_HIGHLIGHT_MANAGER, active: true });
      }
    }
    
    if (leaf && leaf.view instanceof HighlightManagerView) {
      leaf.view.init(this);
      leaf.view.render();
      workspace.revealLeaf(leaf);
    }
  }

  /**
   * Helper that executes the export, handling conflicts dynamically.
   */
  async performExport(
    pdfPath: string,
    outputPath: string,
    format: ExportFormat,
    conflict: ExportConflictBehavior,
    highlights: PdfHighlight[]
  ) {
    const content = exportToMarkdown(highlights, this.settings, format);
    await this.writeMarkdownFile(outputPath, content, conflict);
  }

  /**
   * Safe markdown file writing.
   */
  async writeMarkdownFile(filePath: string, content: string, conflict: ExportConflictBehavior) {
    const fileExists = await this.app.vault.adapter.exists(filePath);

    if (!fileExists) {
      await this.createFileFolder(filePath);
      await this.app.vault.create(filePath, content);
      new Notice(`RePDF: Saved to ${filePath}`);
      return;
    }

    if (conflict === "overwrite") {
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (file instanceof TFile) {
        await this.app.vault.modify(file, content);
        new Notice(`RePDF: Overwrote ${filePath}`);
      }
    } else if (conflict === "append") {
      const file = this.app.vault.getAbstractFileByPath(filePath);
      if (file instanceof TFile) {
        const oldContent = await this.app.vault.read(file);
        await this.app.vault.modify(file, `${oldContent}\n\n${content}`);
        new Notice(`RePDF: Appended to ${filePath}`);
      }
    } else if (conflict === "new-version") {
      const nextPath = getIncrementedPath(filePath, (p) => {
        const absFile = this.app.vault.getAbstractFileByPath(p);
        return absFile !== null;
      });
      await this.createFileFolder(nextPath);
      await this.app.vault.create(nextPath, content);
      new Notice(`RePDF: Created new version ${nextPath}`);
    } else if (conflict === "ask") {
      const resolveModal = new ConflictResolveModal(this.app, async (choice) => {
        await this.writeMarkdownFile(filePath, content, choice);
      });
      resolveModal.open();
    }
  }

  async createFileFolder(filePath: string) {
    const parts = filePath.split("/");
    if (parts.length > 1) {
      const folderPath = parts.slice(0, -1).join("/");
      const folderExists = await this.app.vault.adapter.exists(folderPath);
      if (!folderExists) {
        await this.app.vault.createFolder(folderPath);
      }
    }
  }

  addPdfHeaderButtons() {
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (view.getViewType() === "pdf") {
        if (!(view as any).repdfButtonsAdded) {
          (view as any).repdfButtonsAdded = true;

          // 1. Save Highlight Action Button
          (view as any).addAction("highlighter", "Save Selected Text as Highlight", () => {
            const pdfPath = (view as any).file?.path;
            if (!pdfPath) {
              new Notice("RePDF: No active PDF document found.");
              return;
            }

            const selection = getPdfSelection(this.app);
            if (!selection || !selection.text) {
              new Notice("RePDF: Please select text in the PDF document first.");
              return;
            }

            const modal = new HighlightModal(
              this.app,
              pdfPath,
              selection.page,
              selection.text,
              selection.rects,
              this.settings,
              async (newHighlight) => {
                addHighlight(newHighlight);
                new Notice("RePDF: Highlight saved.");
              }
            );
            modal.open();
          });

          // 2. Export Highlights Action Button
          (view as any).addAction("download", "Export PDF Highlights to Markdown", () => {
            const pdfPath = (view as any).file?.path;
            if (!pdfPath) {
              new Notice("RePDF: No active PDF document found.");
              return;
            }

            const pdfHighlights = getHighlightsByPdf(pdfPath);
            if (pdfHighlights.length === 0) {
              new Notice("RePDF: No saved highlights found for this PDF.");
              return;
            }

            const modal = new ExportModal(
              this.app,
              pdfPath,
              pdfHighlights,
              this.settings,
              (outputPath, format, conflict, filtered) => {
                this.performExport(pdfPath, outputPath, format, conflict, filtered);
              }
            );
            modal.open();
          });

          // 3. Open Highlight Manager Action Button
          (view as any).addAction("list", "Open Highlight Manager", () => {
            this.activateManagerView();
          });
        }
      }
    });
  }

  refreshPdfHighlights() {
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view;
      if (view.getViewType() === "pdf") {
        const pdfPath = (view as any).file?.path;
        if (pdfPath) {
          const pdfHighlights = getHighlightsByPdf(pdfPath);
          observePdfViewer(view, pdfHighlights);
        }
      }
    });
  }
}

/**
 * Clean UI Modal confirming overwrite choice.
 */
class ConflictResolveModal extends Modal {
  private onChoice: (choice: "overwrite" | "append" | "new-version") => void;

  constructor(app: App, onChoice: (choice: "overwrite" | "append" | "new-version") => void) {
    super(app);
    this.onChoice = onChoice;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("repdf-modal-container");

    contentEl.createEl("h3", { text: "File Already Exists", cls: "repdf-title" });
    contentEl.createEl("p", { 
      text: "A file already exists at the export path. How would you like to resolve this?", 
      cls: "repdf-subtitle" 
    });

    const btnGroup = contentEl.createEl("div", { cls: "repdf-btn-group" });

    const cancelBtn = btnGroup.createEl("button", { cls: "repdf-btn repdf-btn-secondary", text: "Cancel" });
    cancelBtn.addEventListener("click", () => this.close());

    const appendBtn = btnGroup.createEl("button", { cls: "repdf-btn repdf-btn-secondary", text: "Append" });
    appendBtn.addEventListener("click", () => {
      this.onChoice("append");
      this.close();
    });

    const newVerBtn = btnGroup.createEl("button", { cls: "repdf-btn repdf-btn-primary", text: "New Version" });
    newVerBtn.addEventListener("click", () => {
      this.onChoice("new-version");
      this.close();
    });

    const overwriteBtn = btnGroup.createEl("button", { cls: "repdf-btn repdf-btn-danger", text: "Overwrite" });
    overwriteBtn.addEventListener("click", () => {
      this.onChoice("overwrite");
      this.close();
    });
  }

  onClose() {
    this.contentEl.empty();
  }
}

/**
 * Obsidian Settings Tab UI.
 */
class RePdfSettingTab extends PluginSettingTab {
  plugin: RePdfPlugin;

  // Temporary preset inputs
  private newKey: string = "chapter";
  private newValue: string = "";
  private newLabel: string = "";
  private newColor: string = "#3B82F6";

  constructor(app: App, plugin: RePdfPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "RePDF Settings" });

    // General settings
    containerEl.createEl("h3", { text: "General Export Configurations" });

    new Setting(containerEl)
      .setName("Default Highlight Color")
      .setDesc("Fallback color for selections without associated label colors.")
      .addColorPicker((color) =>
        color
          .setValue(this.plugin.settings.defaultHighlightColor)
          .onChange(async (value) => {
            this.plugin.settings.defaultHighlightColor = value;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("Default Export Format")
      .setDesc("Select structural layout format for markdown notes.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("bullet", "Simple Bullet List")
          .addOption("bullet-with-labels", "Bullet List with Labels")
          .addOption("grouped-by-chapter", "Grouped by Chapter Notes")
          .addOption("table", "Literature Review Table")
          .setValue(this.plugin.settings.defaultExportFormat)
          .onChange(async (value) => {
            this.plugin.settings.defaultExportFormat = value as ExportFormat;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("Default Export Folder")
      .setDesc("Subdirectory to place markdown extracts in if not saving beside PDF.")
      .addText((text) =>
        text
          .setPlaceholder("e.g. Research Notes")
          .setValue(this.plugin.settings.defaultExportFolder)
          .onChange(async (value) => {
            this.plugin.settings.defaultExportFolder = value;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("Export Beside PDF By Default")
      .setDesc("Saves exported notes in the same folder as the source PDF. Overrides custom export folder.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.exportBesidePdfByDefault)
          .onChange(async (value) => {
            this.plugin.settings.exportBesidePdfByDefault = value;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("Filename Template")
      .setDesc("Specify export filename using {{pdfName}} template.")
      .addText((text) =>
        text
          .setValue(this.plugin.settings.filenameTemplate)
          .onChange(async (value) => {
            this.plugin.settings.filenameTemplate = value;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("Include Page Numbers")
      .setDesc("Appends page number references [p. X] to extracts.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.includePageNumber)
          .onChange(async (value) => {
            this.plugin.settings.includePageNumber = value;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("Include Note Comments")
      .setDesc("Append your research context note text underneath the highlight.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.includeNotes)
          .onChange(async (value) => {
            this.plugin.settings.includeNotes = value;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("Include PDF Page Backlinks")
      .setDesc("Appends direct links [[my-file.pdf#page=5]] to the export lines.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.includeSourceLink)
          .onChange(async (value) => {
            this.plugin.settings.includeSourceLink = value;
            await this.plugin.savePluginData();
          })
      );

    new Setting(containerEl)
      .setName("File Conflict Behavior")
      .setDesc("Action when a note already exists at the output path.")
      .addDropdown((dropdown) =>
        dropdown
          .addOption("ask", "Ask every time")
          .addOption("overwrite", "Overwrite file")
          .addOption("append", "Append content")
          .addOption("new-version", "Create new version")
          .setValue(this.plugin.settings.conflictBehavior)
          .onChange(async (value) => {
            this.plugin.settings.conflictBehavior = value as ExportConflictBehavior;
            await this.plugin.savePluginData();
          })
      );

    containerEl.createEl("h3", { text: "UI Preferences" });

    new Setting(containerEl)
      .setName("Compact Mode")
      .setDesc("Hides extra padding and uses smaller fonts in views.")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.compactMode)
          .onChange(async (value) => {
            this.plugin.settings.compactMode = value;
            await this.plugin.savePluginData();
          })
      );

    // Label presets manager
    containerEl.createEl("h3", { text: "Manage Label Presets" });
    
    const presetDesc = containerEl.createEl("div", { 
      cls: "setting-item-description", 
      text: "Define keys (chapter, purpose) and values (introduction, quote) to quickly categorize highlights." 
    });
    presetDesc.style.marginBottom = "14px";

    const presetsContainer = containerEl.createEl("div", { cls: "repdf-presets-container" });
    
    this.plugin.settings.labelPresets.forEach((p) => {
      const row = presetsContainer.createEl("div", { cls: "repdf-preset-row" });
      const info = row.createEl("div", { cls: "repdf-preset-info" });
      
      const colorPreview = info.createEl("input", {
        type: "color",
        value: p.color,
        cls: "repdf-color-preview"
      });
      colorPreview.addEventListener("change", async (e: any) => {
        p.color = e.target.value;
        await this.plugin.savePluginData();
      });

      const presetText = info.createSpan({ text: `${p.key}:${p.value} (${p.label})` });
      presetText.setAttribute("style", "font-weight: 500;");

      const delBtn = row.createEl("button", {
        cls: "repdf-btn repdf-btn-secondary",
        text: "Remove"
      });
      delBtn.setAttribute("style", "padding: 4px 10px; font-size: 0.75rem;");
      delBtn.addEventListener("click", async () => {
        this.plugin.settings.labelPresets = deletePreset(this.plugin.settings.labelPresets, p.id);
        await this.plugin.savePluginData();
        this.display(); // Redraw settings tab
      });
    });

    // Add preset inputs
    const addPresetContainer = containerEl.createEl("div");
    addPresetContainer.setAttribute("style", "margin-top: 20px; padding: 14px; background-color: var(--background-secondary); border-radius: var(--repdf-radius-md); border: 1px dashed var(--repdf-border-color);");
    const addPresetTitle = addPresetContainer.createEl("h4", { text: "Add Custom Preset" });
    addPresetTitle.setAttribute("style", "margin-top: 0; margin-bottom: 12px;");

    const keySetting = new Setting(addPresetContainer)
      .setName("Label Key")
      .addText((text) =>
        text
          .setPlaceholder("e.g. chapter, purpose, topic")
          .setValue(this.newKey)
          .onChange((value) => { this.newKey = value; })
      );

    const valSetting = new Setting(addPresetContainer)
      .setName("Label Value")
      .addText((text) =>
        text
          .setPlaceholder("e.g. results, contrast")
          .setValue(this.newValue)
          .onChange((value) => { this.newValue = value; })
      );

    const labelSetting = new Setting(addPresetContainer)
      .setName("Label Display Name")
      .addText((text) =>
        text
          .setPlaceholder("e.g. Results, Contrast Point")
          .setValue(this.newLabel)
          .onChange((value) => { this.newLabel = value; })
      );

    const colorSetting = new Setting(addPresetContainer)
      .setName("Preset Color")
      .addColorPicker((colorPicker) =>
        colorPicker
          .setValue(this.newColor)
          .onChange((value) => { this.newColor = value; })
      );

    const addBtnRow = addPresetContainer.createEl("div");
    addBtnRow.setAttribute("style", "display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px;");

    const resetBtn = addBtnRow.createEl("button", {
      cls: "repdf-btn repdf-btn-secondary",
      text: "Reset to Default Presets"
    });
    resetBtn.addEventListener("click", async () => {
      if (confirm("Reset preset lists to defaults? All custom presets will be overwritten.")) {
        this.plugin.settings = resetLabelPresetsToDefault(this.plugin.settings);
        await this.plugin.savePluginData();
        this.display();
      }
    });

    const savePresetBtn = addBtnRow.createEl("button", {
      cls: "repdf-btn repdf-btn-primary",
      text: "Add Preset"
    });
    savePresetBtn.addEventListener("click", async () => {
      if (!this.newKey.trim() || !this.newValue.trim() || !this.newLabel.trim()) {
        new Notice("RePDF: Please fill in all fields.");
        return;
      }

      const res = addPreset(this.plugin.settings.labelPresets, {
        key: this.newKey.trim(),
        value: this.newValue.trim(),
        label: this.newLabel.trim(),
        color: this.newColor
      });

      if (res.success) {
        this.plugin.settings.labelPresets = res.presets;
        await this.plugin.savePluginData();
        
        // Reset local input states
        this.newValue = "";
        this.newLabel = "";
        this.display();
        
        new Notice("RePDF: Preset added.");
      } else {
        new Notice(`RePDF: Error - ${res.error}`);
      }
    });
  }
}
