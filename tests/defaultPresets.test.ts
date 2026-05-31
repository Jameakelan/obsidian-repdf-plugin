import { describe, it, expect } from "vitest";
import { defaultPresets } from "../src/defaultPresets";

describe("Default Presets", () => {
  it("has default chapter and purpose presets", () => {
    expect(defaultPresets.length).toBeGreaterThan(0);
  });

  it("contains chapter:introduction with yellow color", () => {
    const intro = defaultPresets.find(p => p.key === "chapter" && p.value === "introduction");
    expect(intro).toBeDefined();
    expect(intro?.color).toBe("#FACC15");
  });

  it("contains chapter:methodology with blue color", () => {
    const methodology = defaultPresets.find(p => p.key === "chapter" && p.value === "methodology");
    expect(methodology).toBeDefined();
    expect(methodology?.color).toBe("#60A5FA");
  });

  it("contains chapter:research_gap with dark red color", () => {
    const gap = defaultPresets.find(p => p.key === "chapter" && p.value === "research_gap");
    expect(gap).toBeDefined();
    expect(gap?.color).toBe("#B91C1C");
  });

  it("contains purpose:evidence", () => {
    const evidence = defaultPresets.find(p => p.key === "purpose" && p.value === "evidence");
    expect(evidence).toBeDefined();
  });

  it("contains purpose:quote", () => {
    const quote = defaultPresets.find(p => p.key === "purpose" && p.value === "quote");
    expect(quote).toBeDefined();
  });
});
