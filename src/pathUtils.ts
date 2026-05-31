import { ExportOptions, PluginSettings } from "./types";

/**
 * Returns the folder path of a given file path.
 * Example: "Papers/KOA/smartwatch-koa.pdf" -> "Papers/KOA"
 * Example: "example.pdf" -> ""
 */
export function getPdfFolderPath(pdfPath: string): string {
  const parts = pdfPath.split("/");
  if (parts.length <= 1) {
    return "";
  }
  return parts.slice(0, -1).join("/");
}

/**
 * Returns the base name of the PDF file (without folder path and extension).
 * Example: "Papers/KOA/smartwatch-koa.pdf" -> "smartwatch-koa"
 * Example: "example.pdf" -> "example"
 */
export function getPdfBaseName(pdfPath: string): string {
  const filename = pdfPath.split("/").pop() || "";
  const lastDotIndex = filename.lastIndexOf(".");
  if (lastDotIndex === -1) {
    return filename;
  }
  return filename.substring(0, lastDotIndex);
}

/**
 * Replaces {{pdfName}} in the filename template and returns the formatted filename.
 */
export function applyFilenameTemplate(pdfPath: string, template: string): string {
  const pdfName = getPdfBaseName(pdfPath);
  return template.replace(/\{\{pdfName\}\}/g, pdfName);
}

/**
 * Builds the default export path, placing it beside the PDF.
 * Example: "Papers/KOA/smartwatch-koa.pdf", "{{pdfName}}-highlights.md" -> "Papers/KOA/smartwatch-koa-highlights.md"
 */
export function buildDefaultExportPath(pdfPath: string, filenameTemplate: string): string {
  const folder = getPdfFolderPath(pdfPath);
  const formattedFilename = applyFilenameTemplate(pdfPath, filenameTemplate);
  return folder ? `${folder}/${formattedFilename}` : formattedFilename;
}

/**
 * Resolves where the export markdown should be saved based on options and settings.
 */
export function resolveExportPath(options: ExportOptions, settings: PluginSettings): string {
  // 1. If custom outputPath exists, use it
  if (options.outputPath && options.outputPath.trim().length > 0) {
    return options.outputPath;
  }

  // 2. If settings.exportBesidePdfByDefault is true, save beside PDF
  if (settings.exportBesidePdfByDefault) {
    return buildDefaultExportPath(options.pdfPath, settings.filenameTemplate);
  }

  // 3. If settings.defaultExportFolder exists, save in default folder
  if (settings.defaultExportFolder && settings.defaultExportFolder.trim().length > 0) {
    const folder = settings.defaultExportFolder.trim().replace(/\/+$/, "");
    const formattedFilename = applyFilenameTemplate(options.pdfPath, settings.filenameTemplate);
    return `${folder}/${formattedFilename}`;
  }

  // 4. Fallback: save beside PDF
  return buildDefaultExportPath(options.pdfPath, settings.filenameTemplate);
}

/**
 * Generates the next available version file path if duplicate exists.
 * Example: "Papers/KOA/smartwatch-koa-highlights.md" -> "Papers/KOA/smartwatch-koa-highlights-1.md"
 */
export function getIncrementedPath(filePath: string, existsFn: (path: string) => boolean): string {
  if (!existsFn(filePath)) {
    return filePath;
  }

  const lastDotIndex = filePath.lastIndexOf(".");
  let base = filePath;
  let ext = "";
  if (lastDotIndex !== -1) {
    base = filePath.substring(0, lastDotIndex);
    ext = filePath.substring(lastDotIndex);
  }

  let counter = 1;
  while (true) {
    const candidate = `${base}-${counter}${ext}`;
    if (!existsFn(candidate)) {
      return candidate;
    }
    counter++;
  }
}
