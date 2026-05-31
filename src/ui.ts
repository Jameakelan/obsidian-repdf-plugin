import { LabelPreset } from "./types";

/**
 * Creates an Apple-style label chip badge.
 */
export function createChip(container: HTMLElement, text: string, color: string): HTMLElement {
  const chip = container.createEl("span", { cls: "repdf-chip" });
  
  // Calculate light background from hex color
  // 1A = 10% opacity, 33 = 20% opacity
  let bgColor = "#CCCCCC1A";
  let borderColor = "#CCCCCC40";
  if (color && color.startsWith("#")) {
    bgColor = `${color}1A`;
    borderColor = `${color}33`;
  } else if (color) {
    bgColor = color;
  }

  chip.style.backgroundColor = bgColor;
  chip.style.color = color || "var(--text-normal)";
  chip.style.borderColor = borderColor;

  const dot = chip.createEl("span", { cls: "repdf-chip-dot" });
  dot.style.backgroundColor = color || "var(--text-muted)";

  chip.createSpan({ text: text });
  return chip;
}

/**
 * Attaches a progressive disclosure accordion to an element.
 */
export function setupProgressiveDisclosure(
  trigger: HTMLElement,
  content: HTMLElement,
  labelOpen: string = "Less options",
  labelClosed: string = "More options"
): void {
  trigger.addClass("repdf-disclosure-trigger");
  trigger.setText(labelClosed);
  content.addClass("repdf-disclosure-content");

  trigger.addEventListener("click", () => {
    const isOpen = content.hasClass("open");
    if (isOpen) {
      content.removeClass("open");
      trigger.setText(labelClosed);
    } else {
      content.addClass("open");
      trigger.setText(labelOpen);
    }
  });
}
