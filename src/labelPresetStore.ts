import { LabelPreset } from "./types";

/**
 * Adds a new label preset to the list. Prevents duplicate key:value pairs.
 */
export function addPreset(
  presets: LabelPreset[],
  newPreset: Omit<LabelPreset, "id"> & { id?: string }
): { success: boolean; presets: LabelPreset[]; error?: string } {
  const key = newPreset.key.trim().toLowerCase();
  const value = newPreset.value.trim().toLowerCase();

  const isDuplicate = presets.some(
    (p) => p.key.toLowerCase() === key && p.value.toLowerCase() === value
  );

  if (isDuplicate) {
    return {
      success: false,
      presets,
      error: `Duplicate preset for ${key}:${value} already exists.`
    };
  }

  const id = newPreset.id || `pr_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const added: LabelPreset = {
    ...newPreset,
    id,
    key,
    value
  };

  return {
    success: true,
    presets: [...presets, added]
  };
}

/**
 * Edits an existing preset's properties (label, color, description, value).
 * Prevents editing values to duplicate an existing key:value.
 */
export function editPreset(
  presets: LabelPreset[],
  id: string,
  updates: Partial<Omit<LabelPreset, "id">>
): { success: boolean; presets: LabelPreset[]; error?: string } {
  const target = presets.find((p) => p.id === id);
  if (!target) {
    return { success: false, presets, error: "Preset not found." };
  }

  const newKey = (updates.key !== undefined ? updates.key : target.key).trim().toLowerCase();
  const newValue = (updates.value !== undefined ? updates.value : target.value).trim().toLowerCase();

  // If changing key/value, check for conflict with other presets
  if (newKey !== target.key || newValue !== target.value) {
    const isConflict = presets.some(
      (p) => p.id !== id && p.key.toLowerCase() === newKey && p.value.toLowerCase() === newValue
    );
    if (isConflict) {
      return {
        success: false,
        presets,
        error: `Cannot update: Duplicate preset for ${newKey}:${newValue} already exists.`
      };
    }
  }

  const updatedPresets = presets.map((p) => {
    if (p.id === id) {
      return {
        ...p,
        ...updates,
        key: updates.key !== undefined ? newKey : p.key,
        value: updates.value !== undefined ? newValue : p.value
      };
    }
    return p;
  });

  return {
    success: true,
    presets: updatedPresets
  };
}

/**
 * Deletes a preset by id.
 */
export function deletePreset(presets: LabelPreset[], id: string): LabelPreset[] {
  return presets.filter((p) => p.id !== id);
}

/**
 * Reorders presets by moving an item from one index to another.
 */
export function reorderPresets(presets: LabelPreset[], fromIndex: number, toIndex: number): LabelPreset[] {
  if (fromIndex < 0 || fromIndex >= presets.length || toIndex < 0 || toIndex >= presets.length) {
    return presets;
  }
  const result = [...presets];
  const [removed] = result.splice(fromIndex, 1);
  result.splice(toIndex, 0, removed);
  return result;
}
