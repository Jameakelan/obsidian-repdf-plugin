import { describe, it, expect } from "vitest";
import { addPreset, editPreset, deletePreset, reorderPresets } from "../src/labelPresetStore";
import { LabelPreset } from "../src/types";

describe("Label Preset Store", () => {
  const initialPresets: LabelPreset[] = [
    { id: "ch_intro", key: "chapter", value: "introduction", label: "Introduction", color: "#FACC15" },
    { id: "ch_method", key: "chapter", value: "methodology", label: "Methodology", color: "#60A5FA" }
  ];

  it("can add a custom preset", () => {
    const newPreset = {
      key: "chapter",
      value: "background",
      label: "Background",
      color: "#FDE68A"
    };

    const res = addPreset(initialPresets, newPreset);
    expect(res.success).toBe(true);
    expect(res.presets.length).toBe(3);
    const added = res.presets.find(p => p.value === "background");
    expect(added).toBeDefined();
    expect(added?.color).toBe("#FDE68A");
  });

  it("prevents duplicate key:value pairs", () => {
    const duplicate = {
      key: "chapter",
      value: "introduction",
      label: "Introduction Duplicate",
      color: "#000000"
    };

    const res = addPreset(initialPresets, duplicate);
    expect(res.success).toBe(false);
    expect(res.presets.length).toBe(2);
    expect(res.error).toContain("already exists");
  });

  it("can edit preset properties (e.g. color)", () => {
    // Add first to get list
    const resAdd = addPreset(initialPresets, {
      id: "ch_bg",
      key: "chapter",
      value: "background",
      label: "Background",
      color: "#FDE68A"
    });
    
    const resEdit = editPreset(resAdd.presets, "ch_bg", { color: "#FBBF24" });
    expect(resEdit.success).toBe(true);
    const edited = resEdit.presets.find(p => p.id === "ch_bg");
    expect(edited?.color).toBe("#FBBF24");
  });

  it("prevents editing a preset value to an existing duplicate", () => {
    const resEdit = editPreset(initialPresets, "ch_method", { value: "introduction" });
    expect(resEdit.success).toBe(false);
    expect(resEdit.error).toContain("already exists");
  });

  it("can delete a preset", () => {
    const deleted = deletePreset(initialPresets, "ch_intro");
    expect(deleted.length).toBe(1);
    expect(deleted.find(p => p.id === "ch_intro")).toBeUndefined();
  });

  it("can reorder presets", () => {
    const reordered = reorderPresets(initialPresets, 0, 1);
    expect(reordered[0].id).toBe("ch_method");
    expect(reordered[1].id).toBe("ch_intro");
  });

  it("simulates save and reload persistence", () => {
    // Save state
    const resAdd = addPreset(initialPresets, {
      id: "ch_persist",
      key: "chapter",
      value: "persisted",
      label: "Persisted",
      color: "#4ADE80"
    });

    const serializedState = JSON.stringify(resAdd.presets);

    // Reload state
    const reloadedPresets: LabelPreset[] = JSON.parse(serializedState);
    expect(reloadedPresets.length).toBe(3);
    expect(reloadedPresets.find(p => p.id === "ch_persist")).toBeDefined();
  });
});
