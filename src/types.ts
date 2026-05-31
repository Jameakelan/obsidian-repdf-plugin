export interface LabelPreset {
  id: string;
  key: string;      // e.g. "chapter" or "purpose" or "topic"
  value: string;    // e.g. "introduction" or "evidence"
  label: string;    // e.g. "Introduction" or "Evidence"
  color: string;    // e.g. "#FACC15" or HSL
  description?: string;
}

/**
 * A single highlight rectangle stored as page-relative normalized ratios (0..1).
 * This ensures the highlight position scales correctly at any zoom level.
 */
export interface PdfHighlightRect {
  page: number;   // page number this rect belongs to
  x: number;      // left edge as ratio of page width
  y: number;      // top edge as ratio of page height
  width: number;  // width as ratio of page width
  height: number; // height as ratio of page height
}

export interface PdfHighlight {
  id: string;
  pdfPath: string;
  page: number;
  text: string;
  color: string;
  labels: Record<string, string>; // e.g. { "chapter": "introduction", "purpose": "evidence" }
  note?: string;
  rects?: PdfHighlightRect[]; // normalized page-relative rectangles for precise rendering
  createdAt: string;
  updatedAt?: string;
}

export type ExportFormat = "bullet" | "bullet-with-labels" | "grouped-by-chapter" | "table";

export type ExportConflictBehavior = "ask" | "overwrite" | "append" | "new-version";

export interface PluginSettings {
  defaultHighlightColor: string;
  defaultExportFormat: ExportFormat;
  defaultExportFolder: string;
  exportBesidePdfByDefault: boolean;
  filenameTemplate: string;
  includePageNumber: boolean;
  includeNotes: boolean;
  includeSourceLink: boolean;
  groupBy: "none" | "chapter" | "purpose" | "color" | "page";
  labelPresets: LabelPreset[];
  conflictBehavior: ExportConflictBehavior;
  compactMode: boolean;
  showAdvancedOptionsByDefault: boolean;
}

export interface ExportOptions {
  pdfPath: string;
  outputFolder: string;
  outputFileName: string;
  outputPath: string;
  format: ExportFormat;
  filters?: {
    chapter?: string[];
    purpose?: string[];
    topic?: string[];
    color?: string[];
    pageFrom?: number;
    pageTo?: number;
  };
  conflictBehavior: ExportConflictBehavior;
}
