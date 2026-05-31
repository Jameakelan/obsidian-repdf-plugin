import { describe, it, expect } from "vitest";
import {
  getPdfFolderPath,
  getPdfBaseName,
  buildDefaultExportPath,
  resolveExportPath,
  getIncrementedPath,
  applyFilenameTemplate
} from "../src/pathUtils";
import { PluginSettings, ExportOptions } from "../src/types";

const mockSettings: PluginSettings = {
  defaultHighlightColor: "#FACC15",
  defaultExportFormat: "bullet",
  defaultExportFolder: "",
  exportBesidePdfByDefault: true,
  filenameTemplate: "{{pdfName}}-highlights.md",
  includePageNumber: true,
  includeNotes: true,
  includeSourceLink: true,
  groupBy: "none",
  labelPresets: [],
  conflictBehavior: "ask",
  compactMode: false,
  showAdvancedOptionsByDefault: false
};

const mockExportOptions: ExportOptions = {
  pdfPath: "Papers/KOA/smartwatch-koa.pdf",
  outputFolder: "",
  outputFileName: "",
  outputPath: "",
  format: "bullet",
  conflictBehavior: "ask"
};

describe("Path Utilities", () => {
  describe("getPdfFolderPath", () => {
    it("returns folder path for nested PDF", () => {
      expect(getPdfFolderPath("Papers/KOA/smartwatch-koa.pdf")).toBe("Papers/KOA");
    });

    it("returns empty string for PDF in vault root", () => {
      expect(getPdfFolderPath("example.pdf")).toBe("");
    });
  });

  describe("getPdfBaseName", () => {
    it("extracts base name from nested path", () => {
      expect(getPdfBaseName("Papers/KOA/smartwatch-koa.pdf")).toBe("smartwatch-koa");
    });

    it("extracts base name from root path", () => {
      expect(getPdfBaseName("example.pdf")).toBe("example");
    });
  });

  describe("buildDefaultExportPath", () => {
    it("saves exported markdown beside the current PDF by default", () => {
      const pdfPath = "Papers/KOA/smartwatch-koa.pdf";
      const template = "{{pdfName}}-highlights.md";
      const result = buildDefaultExportPath(pdfPath, template);
      expect(result).toBe("Papers/KOA/smartwatch-koa-highlights.md");
    });

    it("saves exported markdown in vault root if PDF is in root", () => {
      const pdfPath = "example.pdf";
      const template = "{{pdfName}}-highlights.md";
      const result = buildDefaultExportPath(pdfPath, template);
      expect(result).toBe("example-highlights.md");
    });
  });

  describe("resolveExportPath", () => {
    it("resolves to custom outputPath when provided", () => {
      const options: ExportOptions = {
        ...mockExportOptions,
        outputPath: "Custom/path/my-note.md"
      };
      const result = resolveExportPath(options, mockSettings);
      expect(result).toBe("Custom/path/my-note.md");
    });

    it("resolves to defaultExportFolder when exportBesidePdfByDefault is false", () => {
      const settings: PluginSettings = {
        ...mockSettings,
        defaultExportFolder: "Research Notes",
        exportBesidePdfByDefault: false
      };
      const result = resolveExportPath(mockExportOptions, settings);
      expect(result).toBe("Research Notes/smartwatch-koa-highlights.md");
    });

    it("resolves beside PDF even if defaultExportFolder exists when exportBesidePdfByDefault is true", () => {
      const settings: PluginSettings = {
        ...mockSettings,
        defaultExportFolder: "Research Notes",
        exportBesidePdfByDefault: true
      };
      const result = resolveExportPath(mockExportOptions, settings);
      expect(result).toBe("Papers/KOA/smartwatch-koa-highlights.md");
    });

    it("resolves beside PDF as fallback when no folder or settings are defined", () => {
      const settings: PluginSettings = {
        ...mockSettings,
        defaultExportFolder: "",
        exportBesidePdfByDefault: false
      };
      const result = resolveExportPath(mockExportOptions, settings);
      expect(result).toBe("Papers/KOA/smartwatch-koa-highlights.md");
    });
  });

  describe("Filename Template", () => {
    it("handles customized templates correctly", () => {
      const pdfPath = "Papers/KOA/smartwatch-koa.pdf";
      const template = "{{pdfName}}-research-extract.md";
      const filename = applyFilenameTemplate(pdfPath, template);
      expect(filename).toBe("smartwatch-koa-research-extract.md");
    });
  });

  describe("getIncrementedPath (Duplicate file naming behavior)", () => {
    it("returns original path if it does not exist", () => {
      const exists = () => false;
      const result = getIncrementedPath("Papers/KOA/smartwatch-koa-highlights.md", exists);
      expect(result).toBe("Papers/KOA/smartwatch-koa-highlights.md");
    });

    it("returns -1 version if original exists", () => {
      const existing = ["Papers/KOA/smartwatch-koa-highlights.md"];
      const exists = (p: string) => existing.includes(p);
      const result = getIncrementedPath("Papers/KOA/smartwatch-koa-highlights.md", exists);
      expect(result).toBe("Papers/KOA/smartwatch-koa-highlights-1.md");
    });

    it("returns -2 version if original and -1 version exist", () => {
      const existing = [
        "Papers/KOA/smartwatch-koa-highlights.md",
        "Papers/KOA/smartwatch-koa-highlights-1.md"
      ];
      const exists = (p: string) => existing.includes(p);
      const result = getIncrementedPath("Papers/KOA/smartwatch-koa-highlights.md", exists);
      expect(result).toBe("Papers/KOA/smartwatch-koa-highlights-2.md");
    });
  });
});
