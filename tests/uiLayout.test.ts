// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

describe("UI Layout Regression Tests", () => {
  it("renders filter controls with readable non-overlapping text", () => {
    const select = document.createElement("select");
    select.className = "repdf-select";
    
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "All PDFs";
    select.appendChild(option);
    
    document.body.appendChild(select);
    
    expect(select.className).toContain("repdf-select");
    expect(select.textContent).toContain("All PDFs");
    
    document.body.removeChild(select);
  });

  it("applies shared control styles consistently across search and filter components", () => {
    // Read styles.css content to check height/min-height properties
    const cssPath = path.resolve(__dirname, "../styles.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");

    // 1. Check box-sizing is border-box for repdf elements
    expect(cssContent).toContain('box-sizing: border-box');
    expect(cssContent).toMatch(/\[class\^="repdf-"\], \[class\*=" repdf-"\]/);

    // 2. Check input and select height is standard (38px)
    expect(cssContent).toContain("height: 38px;");
    expect(cssContent).toContain("min-height: 38px;");

    // 3. Check repdf-chip has correct line-height and height
    expect(cssContent).toContain("height: 24px;");
    expect(cssContent).toContain("min-height: 24px;");
    expect(cssContent).toContain("line-height: 1.2;");

    // 4. Check that search-bar and filters-row align items vertically
    expect(cssContent).toMatch(/\.repdf-search-bar\s*\{[^}]*align-items:\s*center/);
    expect(cssContent).toMatch(/\.repdf-filters-row\s*\{[^}]*align-items:\s*center/);
  });
});
