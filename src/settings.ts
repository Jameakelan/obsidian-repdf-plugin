import { PluginSettings } from "./types";
import { defaultPresets } from "./defaultPresets";

export const DEFAULT_SETTINGS: PluginSettings = {
  defaultHighlightColor: "#FACC15", // yellow
  defaultExportFormat: "bullet",
  defaultExportFolder: "",
  exportBesidePdfByDefault: true,
  filenameTemplate: "{{pdfName}}-highlights.md",
  includePageNumber: true,
  includeNotes: true,
  includeSourceLink: true,
  groupBy: "none",
  labelPresets: defaultPresets,
  conflictBehavior: "ask",
  compactMode: false,
  showAdvancedOptionsByDefault: false
};

/**
 * Safely merges user-saved settings with default settings.
 */
export function getMergedSettings(userSettings: Partial<PluginSettings> | null | undefined): PluginSettings {
  if (!userSettings) {
    return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  }
  
  const merged = {
    ...DEFAULT_SETTINGS,
    ...userSettings
  };

  // Ensure label presets are deep copied or fall back to defaults
  if (userSettings.labelPresets) {
    merged.labelPresets = JSON.parse(JSON.stringify(userSettings.labelPresets));
  } else {
    merged.labelPresets = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.labelPresets));
  }

  return merged;
}

/**
 * Resets only the label presets in settings to the default presets.
 */
export function resetLabelPresetsToDefault(settings: PluginSettings): PluginSettings {
  settings.labelPresets = JSON.parse(JSON.stringify(defaultPresets));
  return settings;
}
