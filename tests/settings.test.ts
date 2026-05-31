import { describe, it, expect } from "vitest";
import { DEFAULT_SETTINGS, getMergedSettings, resetLabelPresetsToDefault } from "../src/settings";
import { defaultPresets } from "../src/defaultPresets";
import { LabelPreset, PluginSettings } from "../src/types";

describe("Settings Module", () => {
  it("loads default settings correctly", () => {
    expect(DEFAULT_SETTINGS.defaultExportFormat).toBe("bullet");
    expect(DEFAULT_SETTINGS.exportBesidePdfByDefault).toBe(true);
    expect(DEFAULT_SETTINGS.filenameTemplate).toBe("{{pdfName}}-highlights.md");
    expect(DEFAULT_SETTINGS.labelPresets).toEqual(defaultPresets);
  });

  it("merges partial user settings with defaults", () => {
    const userSettings = {
      defaultExportFolder: "Research Notes"
    };

    const merged = getMergedSettings(userSettings);

    expect(merged.defaultExportFolder).toBe("Research Notes");
    // Other values should fall back to defaults
    expect(merged.defaultExportFormat).toBe("bullet");
    expect(merged.exportBesidePdfByDefault).toBe(true);
    expect(merged.filenameTemplate).toBe("{{pdfName}}-highlights.md");
  });

  it("ensures custom export folder and preset configs persist after merge simulation", () => {
    const userSettings = {
      defaultExportFolder: "My Library Notes",
      labelPresets: [
        { id: "custom_1", key: "chapter", value: "custom-ch", label: "Custom Ch", color: "#FF0000" }
      ]
    };

    const merged = getMergedSettings(userSettings);

    expect(merged.defaultExportFolder).toBe("My Library Notes");
    expect(merged.labelPresets.length).toBe(1);
    expect(merged.labelPresets[0].value).toBe("custom-ch");
  });

  it("resets label presets to defaults correctly without changing other settings", () => {
    const settings: PluginSettings = {
      ...DEFAULT_SETTINGS,
      defaultExportFolder: "Preserved Path",
      labelPresets: [
        { id: "custom_1", key: "chapter", value: "custom-ch", label: "Custom Ch", color: "#FF0000" }
      ]
    };

    const resetSettings = resetLabelPresetsToDefault(settings);

    expect(resetSettings.defaultExportFolder).toBe("Preserved Path");
    expect(resetSettings.labelPresets.length).toBe(defaultPresets.length);
    expect(resetSettings.labelPresets[0].value).toBe("introduction");
  });
});
