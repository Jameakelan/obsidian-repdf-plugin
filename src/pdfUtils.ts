import { App, Notice, View } from "obsidian";
import { PdfHighlightRect } from "./types";

type PageDetectionResult = { page: number; pageEl: HTMLElement };

const PAGE_SELECTOR = ".repdf-page[data-page-number], .page[data-page-number]";

/**
 * Gets the file path of the currently active PDF view.
 */
export function getActivePdfPath(app: App): string | null {
  const view = app.workspace.getActiveViewOfType(View);
  if (!view) return null;
  
  if (view.getViewType() === "pdf") {
    const file = (view as any).file;
    return file ? file.path : null;
  }
  return null;
}

/**
 * Attempts to extract selected text, current page, and normalized selection rectangles
 * from the active PDF view. Page detection is DOM-based: we walk the selection's
 * anchor node upward to find the correct .page container rather than relying on
 * viewer.getCurrentPage() which may not reflect the actual selection location.
 */
export function getPdfSelection(app: App): { text: string; page: number; rects: PdfHighlightRect[] } | null {
  const view = app.workspace.getActiveViewOfType(View);
  if (!view || view.getViewType() !== "pdf") return null;

  let selectedText = "";
  
  // 1. Try Obsidian's internal viewer getSelectedText API
  const viewer = (view as any).viewer;
  if (viewer) {
    if (typeof viewer.getSelectedText === "function") {
      selectedText = viewer.getSelectedText();
    } else if (viewer.child && typeof viewer.child.getSelectedText === "function") {
      selectedText = viewer.child.getSelectedText();
    }
  }

  // 2. Fallback to standard window selection
  if (!selectedText) {
    selectedText = window.getSelection()?.toString() || "";
  }

  // 3. Fallback to iframe content selection
  if (!selectedText) {
    const iframe = view.containerEl.querySelector("iframe");
    if (iframe && iframe.contentWindow) {
      selectedText = iframe.contentWindow.getSelection()?.toString() || "";
    }
  }

  // Detect page from the selection DOM — this is the primary, reliable strategy.
  // We walk the selection's anchor node upward to find the .page container.
  const domDetection = detectPageFromSelection(view.containerEl);
  if (domDetection && "error" in domDetection) {
    new Notice("RePDF currently supports highlighting one page at a time.");
    return null;
  }

  let page: number;
  let pageEl: HTMLElement | null;

  if (domDetection) {
    page = domDetection.page;
    pageEl = domDetection.pageEl;
  } else {
    // Fallback to viewer API (may be inaccurate for pages beyond 1)
    page = 1;
    if (viewer) {
      if (typeof viewer.getCurrentPage === "function") {
        page = viewer.getCurrentPage();
      } else if (viewer.child && typeof viewer.child.getCurrentPage === "function") {
        page = viewer.child.getCurrentPage();
      } else if (viewer.pdfViewer && typeof viewer.pdfViewer.currentPageNumber === "number") {
        page = viewer.pdfViewer.currentPageNumber;
      } else if (typeof viewer.page === "number") {
        page = viewer.page;
      }
    }
    pageEl = findPageElement(view.containerEl, page);
  }

  // Capture selection rectangles relative to the detected page element
  const rects = captureSelectionRects(view.containerEl, page, pageEl);

  return {
    text: selectedText.trim(),
    page: page || 1,
    rects
  };
}

/**
 * Detects the PDF page from the current browser selection by walking the DOM.
 * Strategy 1: Walk the anchor node's ancestors to find a .page element with data-page-number.
 * Strategy 2: If DOM traversal fails, find the page with the largest intersection area
 *             between the selection rects and each page's bounding rect.
 */
export function detectPageFromSelection(container: HTMLElement): PageDetectionResult | { error: "multi-page-selection" } | null {
  // Try getting selection from main window, then iframe
  let selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.toString().trim()) {
    const iframe = container.querySelector("iframe");
    if (iframe && iframe.contentWindow) {
      try {
        selection = iframe.contentWindow.getSelection();
      } catch (_) {
        // Cross-origin or access error
      }
    }
  }

  if (!selection || selection.rangeCount === 0) return null;

  // Find page by rect intersection. This avoids stale currentPage values and
  // works when the selection anchor is nested in PDF.js text spans.
  const range = selection.getRangeAt(0);
  const selRects = Array.from(range.getClientRects());
  if (selRects.length === 0) return null;

  const pages = getPdfPages(container).filter((pageEl) => pageEl.hasAttribute("data-page-number"));
  if (pages.length === 0) return null;

  const pagesByRect = selRects
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => findPageForClientRect(rect, pages))
    .filter((result): result is PageDetectionResult => result !== null);
  const uniquePages = new Set(pagesByRect.map((result) => result.page));
  if (uniquePages.size > 1) {
    return { error: "multi-page-selection" };
  }
  if (pagesByRect.length > 0) {
    return pagesByRect[0];
  }

  // Fallback: Walk up from the anchor node to find a page element.
  const anchorPage = findAncestorPageElement(selection.anchorNode);
  if (anchorPage) {
    return anchorPage;
  }

  return null;
}

function findPageForClientRect(rect: DOMRect, pages: HTMLElement[]): PageDetectionResult | null {
  let bestPage: HTMLElement | null = null;
  let bestArea = 0;
  let bestPageNum = 1;

  for (const pageEl of pages) {
    const pageRect = pageEl.getBoundingClientRect();
    const overlapLeft = Math.max(rect.left, pageRect.left);
    const overlapTop = Math.max(rect.top, pageRect.top);
    const overlapRight = Math.min(rect.right, pageRect.right);
    const overlapBottom = Math.min(rect.bottom, pageRect.bottom);
    const totalArea = overlapRight > overlapLeft && overlapBottom > overlapTop
      ? (overlapRight - overlapLeft) * (overlapBottom - overlapTop)
      : 0;

    if (totalArea > bestArea) {
      bestArea = totalArea;
      bestPage = pageEl;
      const pn = parseInt(pageEl.getAttribute("data-page-number")!, 10);
      bestPageNum = isNaN(pn) ? 1 : pn;
    }
  }

  if (bestPage && bestArea > 0) {
    return { page: bestPageNum, pageEl: bestPage };
  }

  return null;
}

function findAncestorPageElement(node: Node | null): PageDetectionResult | null {
  let current: Node | null = node;
  while (current) {
    if (current instanceof HTMLElement && current.matches(PAGE_SELECTOR)) {
      const pageNum = parseInt(current.getAttribute("data-page-number")!, 10);
      if (!isNaN(pageNum)) {
        return { page: pageNum, pageEl: current };
      }
    }
    current = current.parentNode;
  }
  return null;
}

/**
 * Captures the current browser selection's client rects and converts them
 * to page-relative normalized coordinates (0..1 ratios).
 * Each rect includes the page number it belongs to.
 */
export function captureSelectionRects(container: HTMLElement, page: number, pageEl?: HTMLElement | null): PdfHighlightRect[] {
  const normalizedRects: PdfHighlightRect[] = [];

  // Try window selection first, then iframe selection
  let selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) {
    const iframe = container.querySelector("iframe");
    if (iframe && iframe.contentWindow) {
      selection = iframe.contentWindow.getSelection();
    }
  }
  if (!selection || selection.rangeCount === 0) return normalizedRects;

  const pages = getPdfPages(container).filter((pageElement) => pageElement.hasAttribute("data-page-number"));
  const resolvedPageEl = pageEl || findPageElement(container, page);
  const fallbackPages = resolvedPageEl ? [resolvedPageEl] : pages;
  if (fallbackPages.length === 0) return normalizedRects;

  for (let i = 0; i < selection.rangeCount; i++) {
    const range = selection.getRangeAt(i);
    const clientRects = range.getClientRects();
    
    for (let j = 0; j < clientRects.length; j++) {
      const rect = clientRects[j];
      if (rect.width === 0 || rect.height === 0) continue;

      const rectPage = findPageForClientRect(rect, pages.length > 0 ? pages : fallbackPages);
      const rectPageEl = rectPage?.pageEl || resolvedPageEl;
      if (!rectPageEl) continue;
      if (rectPage && rectPage.page !== page) continue;

      const pageRect = rectPageEl.getBoundingClientRect();
      if (pageRect.width === 0 || pageRect.height === 0) continue;

      const x = (rect.left - pageRect.left) / pageRect.width;
      const y = (rect.top - pageRect.top) / pageRect.height;
      const width = rect.width / pageRect.width;
      const height = rect.height / pageRect.height;

      // Only include rects that fall reasonably within the page bounds
      if (x >= -0.1 && y >= -0.1 && x + width <= 1.1 && y + height <= 1.1) {
        normalizedRects.push({
          page: rectPage?.page || page,
          x: Math.max(0, x),
          y: Math.max(0, y),
          width: Math.min(width, 1 - Math.max(0, x)),
          height: Math.min(height, 1 - Math.max(0, y))
        });
      }
    }
  }

  return normalizedRects;
}

/**
 * Helper to find a .page element by data-page-number within a container or its iframe.
 */
function findPageElement(container: HTMLElement, page: number): HTMLElement | null {
  let pageEl = container.querySelector(`.repdf-page[data-page-number="${page}"], .page[data-page-number="${page}"]`) as HTMLElement;
  if (!pageEl) {
    const iframe = container.querySelector("iframe");
    if (iframe && iframe.contentDocument) {
      pageEl = iframe.contentDocument.querySelector(`.repdf-page[data-page-number="${page}"], .page[data-page-number="${page}"]`) as HTMLElement;
    }
  }
  return pageEl;
}

/**
 * Helper to build a mapping from character indices in the cleaned/normalized page text
 * back to character indices in the original text (including spaces, hyphens, and ligatures).
 */
export function buildCleanToOriginalMap(original: string) {
  let cleanStr = "";
  const map: number[] = [];

  let i = 0;
  while (i < original.length) {
    const char = original[i];
    let cleanedChar = char.toLowerCase();
    
    // Replace ligatures
    if (cleanedChar === "\ufb00") { cleanedChar = "ff"; }
    else if (cleanedChar === "\ufb01") { cleanedChar = "fi"; }
    else if (cleanedChar === "\ufb02") { cleanedChar = "fl"; }
    else if (cleanedChar === "\ufb03") { cleanedChar = "ffi"; }
    else if (cleanedChar === "\ufb04") { cleanedChar = "ffl"; }
    // Normalize curly quotes, dashes, etc.
    else if (cleanedChar === "\u201c" || cleanedChar === "\u201d") { cleanedChar = '"'; }
    else if (cleanedChar === "\u2018" || cleanedChar === "\u2019") { cleanedChar = "'"; }
    else if (cleanedChar === "\u2013" || cleanedChar === "\u2014") { cleanedChar = "-"; }

    // Strip spaces, hyphens, soft hyphens, and quotes
    let finalCleaned = "";
    for (let j = 0; j < cleanedChar.length; j++) {
      const c = cleanedChar[j];
      if (!c.match(/[\s\-\u00ad"'“”‘’]/)) {
        finalCleaned += c;
      }
    }

    for (let j = 0; j < finalCleaned.length; j++) {
      map.push(i);
    }
    
    cleanStr += finalCleaned;
    i++;
  }
  return { cleanStr, map };
}

/**
 * Highlights a list of text strings inside a page's text layer by drawing rectangles in a separate overlay layer.
 * If a highlight has normalized rects, renders directly from those rects.
 * Otherwise falls back to text-matching-based rendering for legacy highlights.
 */
export function highlightTextInPage(
  pageEl: HTMLElement,
  highlightsForPage: { text: string; color: string; rects?: PdfHighlightRect[] }[]
) {
  const textLayer = pageEl.querySelector(".textLayer") as HTMLElement;
  if (!textLayer) return;

  // Ensure highlight layer exists as a sibling of textLayer, placed right before it
  let highlightLayer = pageEl.querySelector(".repdf-highlight-layer") as HTMLElement;
  if (!highlightLayer) {
    highlightLayer = document.createElement("div");
    highlightLayer.className = "repdf-highlight-layer";
    textLayer.parentNode?.insertBefore(highlightLayer, textLayer);
  }

  // Clear previous highlight rectangles
  highlightLayer.innerHTML = "";

  if (highlightsForPage.length === 0) return;

  const pageRect = pageEl.getBoundingClientRect();
  const pageNumber = parseInt(pageEl.getAttribute("data-page-number") || "0", 10);

  // Separate highlights into rect-based (new) and text-based (legacy)
  const rectBasedHighlights = highlightsForPage.filter(hl => hl.rects && hl.rects.length > 0);
  const textBasedHighlights = highlightsForPage.filter(hl => !hl.rects || hl.rects.length === 0);

  // --- Render rect-based highlights directly from stored normalized coordinates ---
  rectBasedHighlights.forEach((hl) => {
    for (const nRect of hl.rects!.filter((rect) => rect.page === pageNumber)) {
      const left = nRect.x * pageRect.width;
      const top = nRect.y * pageRect.height;
      const width = nRect.width * pageRect.width;
      const height = nRect.height * pageRect.height;

      if (width === 0 || height === 0) continue;

      const rectEl = document.createElement("div");
      rectEl.className = "repdf-highlight-rect";
      rectEl.style.left = `${left}px`;
      rectEl.style.top = `${top}px`;
      rectEl.style.width = `${width}px`;
      rectEl.style.height = `${height}px`;
      rectEl.style.backgroundColor = hl.color;

      highlightLayer.appendChild(rectEl);
    }
  });

  // --- Render text-based (legacy) highlights via text matching ---
  if (textBasedHighlights.length > 0) {
    renderTextBasedHighlights(pageEl, textLayer, highlightLayer, textBasedHighlights, pageRect);
  }
}

/**
 * Legacy text-matching renderer for highlights that don't have stored rects.
 */
function renderTextBasedHighlights(
  pageEl: HTMLElement,
  textLayer: HTMLElement,
  highlightLayer: HTMLElement,
  highlightsForPage: { text: string; color: string }[],
  pageRect: DOMRect
) {
  const divs = Array.from(textLayer.children) as HTMLElement[];
  if (divs.length === 0) return;

  // Build the page text map
  const divRanges: { el: HTMLElement; start: number; end: number; text: string }[] = [];
  let pageText = "";

  divs.forEach((div) => {
    const text = div.textContent || "";
    const start = pageText.length;
    const end = start + text.length;
    divRanges.push({ el: div, start, end, text });
    pageText += text;
  });

  // Build clean string mapping
  const { cleanStr: pageTextCleaned, map: cleanToOrigMap } = buildCleanToOriginalMap(pageText);

  // Helper to clean target highlight text
  const cleanTarget = (s: string) => {
    const { cleanStr } = buildCleanToOriginalMap(s);
    return cleanStr;
  };

  // Find non-overlapping original index ranges for all highlights
  const resolvedHighlights: { start: number; end: number; color: string }[] = [];

  highlightsForPage.forEach((hl) => {
    const cleanHighlight = cleanTarget(hl.text);
    if (!cleanHighlight) return;

    let searchStart = 0;
    let foundIndex = -1;

    while (true) {
      const idx = pageTextCleaned.indexOf(cleanHighlight, searchStart);
      if (idx === -1) break;

      const origStart = cleanToOrigMap[idx];
      const origEnd = cleanToOrigMap[idx + cleanHighlight.length - 1] + 1;

      // Check overlap with already resolved highlights on the page
      const hasOverlap = resolvedHighlights.some(r => Math.max(origStart, r.start) < Math.min(origEnd, r.end));

      if (!hasOverlap) {
        foundIndex = idx;
        resolvedHighlights.push({ start: origStart, end: origEnd, color: hl.color });
        break;
      }

      searchStart = idx + 1;
    }

    // Fallback: If no non-overlapping occurrence was found, try the first occurrence anyway
    if (foundIndex === -1) {
      const idx = pageTextCleaned.indexOf(cleanHighlight);
      if (idx !== -1) {
        const origStart = cleanToOrigMap[idx];
        const origEnd = cleanToOrigMap[idx + cleanHighlight.length - 1] + 1;
        resolvedHighlights.push({ start: origStart, end: origEnd, color: hl.color });
      }
    }
  });

  // Draw highlights as absolute positioned rectangles
  resolvedHighlights.forEach((hl) => {
    divRanges.forEach((range) => {
      const overlapStart = Math.max(range.start, hl.start);
      const overlapEnd = Math.min(range.end, hl.end);
      const overlapLength = overlapEnd - overlapStart;

      if (overlapLength > 0) {
        const startOffset = overlapStart - range.start;
        const endOffset = overlapEnd - range.start;

        // Find a text node inside the div to create range selection
        let textNode: Node | null = null;
        for (let i = 0; i < range.el.childNodes.length; i++) {
          const child = range.el.childNodes[i];
          if (child.nodeType === Node.TEXT_NODE) {
            textNode = child;
            break;
          }
        }

        if (!textNode && range.el.firstChild) {
          textNode = range.el.firstChild;
        }

        if (textNode) {
          try {
            const domRange = document.createRange();
            domRange.setStart(textNode, startOffset);
            domRange.setEnd(textNode, endOffset);

            const rects = domRange.getClientRects();
            for (let i = 0; i < rects.length; i++) {
              const rect = rects[i];
              if (rect.width === 0 || rect.height === 0) continue;

              const left = rect.left - pageRect.left;
              const top = rect.top - pageRect.top;
              const width = rect.width;
              const height = rect.height;

              const rectEl = document.createElement("div");
              rectEl.className = "repdf-highlight-rect";
              rectEl.style.left = `${left}px`;
              rectEl.style.top = `${top}px`;
              rectEl.style.width = `${width}px`;
              rectEl.style.height = `${height}px`;
              rectEl.style.backgroundColor = hl.color;

              highlightLayer.appendChild(rectEl);
            }
          } catch (err) {
            console.error("RePDF: Failed to calculate character coordinates for highlight", err);
          }
        }
      }
    });
  });
}

/**
 * Helper to retrieve page elements from the main DOM or an iframe document.
 */
export function getPdfPages(container: HTMLElement): HTMLElement[] {
  let pages = Array.from(container.querySelectorAll(".repdf-page[data-page-number], .page[data-page-number]")) as HTMLElement[];
  if (pages.length === 0) {
    const iframe = container.querySelector("iframe");
    if (iframe && iframe.contentDocument) {
      pages = Array.from(iframe.contentDocument.querySelectorAll(".repdf-page[data-page-number], .page[data-page-number]")) as HTMLElement[];
    }
  }
  return pages;
}

/**
 * Helper to resolve the correct MutationObserver target (main page container or iframe document body).
 */
export function getObserveTarget(container: HTMLElement): HTMLElement {
  const iframe = container.querySelector("iframe");
  if (iframe && iframe.contentDocument) {
    return (iframe.contentDocument.body || iframe.contentDocument.documentElement) as HTMLElement;
  }
  return container;
}

/**
 * Listens to dynamic DOM rendering in the PDF.js community viewer and highlights segments on the fly.
 */
export function observePdfViewer(view: any, highlights: any[]) {
  const container = view.containerEl;

  if (view.repdfObserver) {
    view.repdfObserver.disconnect();
  }
  if (view.repdfResizeObserver) {
    view.repdfResizeObserver.disconnect();
  }

  let observer: MutationObserver;
  let resizeObserver: ResizeObserver | null = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => runHighlighting())
    : null;
  const observedResizePages = new WeakSet<HTMLElement>();

  const runHighlighting = () => {
    // Temporarily disconnect observer to prevent triggering infinite self-loop updates
    if (observer) {
      observer.disconnect();
    }

    const pages = getPdfPages(container);
    pages.forEach((pageEl: any) => {
      const pageNumAttr = pageEl.getAttribute("data-page-number");
      if (!pageNumAttr) return;
      const pageNum = parseInt(pageNumAttr, 10);
      if (isNaN(pageNum)) return;

      const pageHighlights = highlights.filter((h) => {
        if (h.rects && h.rects.length > 0) {
          return h.rects.some((rect: PdfHighlightRect) => rect.page === pageNum);
        }
        return h.page === pageNum;
      });
      const textLayer = pageEl.querySelector(".textLayer") as HTMLElement;
      if (textLayer && textLayer.children.length > 0) {
        if (resizeObserver && !observedResizePages.has(pageEl)) {
          resizeObserver.observe(pageEl);
          observedResizePages.add(pageEl);
        }

        const pageRect = pageEl.getBoundingClientRect();
        const highlightLayer = pageEl.querySelector(".repdf-highlight-layer") as HTMLElement | null;
        const currentRectCount = highlightLayer?.querySelectorAll(".repdf-highlight-rect").length || 0;
        const expectedRectCount = pageHighlights.reduce((count, h) => {
          if (h.rects && h.rects.length > 0) {
            return count + h.rects.filter((rect: PdfHighlightRect) => rect.page === pageNum).length;
          }
          return count;
        }, 0);
        const highlightsHash = JSON.stringify({
          pageWidth: pageRect.width,
          pageHeight: pageRect.height,
          highlights: pageHighlights.map(h => ({ id: h.id, text: h.text, color: h.color, rects: h.rects }))
        });
        const currentHash = textLayer.getAttribute("data-repdf-hash");
        const lastDivCount = parseInt(textLayer.getAttribute("data-repdf-div-count") || "0", 10);
        const currentDivCount = textLayer.children.length;

        const needsHighlight =
          currentHash !== highlightsHash ||
          lastDivCount !== currentDivCount ||
          !highlightLayer ||
          (expectedRectCount > 0 && currentRectCount === 0);

        if (needsHighlight) {
          highlightTextInPage(pageEl, pageHighlights);
          textLayer.setAttribute("data-repdf-hash", highlightsHash);
          textLayer.setAttribute("data-repdf-div-count", currentDivCount.toString());
        }
      }
    });

    // Reconnect the observer after updating DOM elements
    const observeTarget = getObserveTarget(container);
    if (observer) {
      observer.observe(observeTarget, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["style", "class", "data-page-number"]
      });
    }
  };

  const observeTarget = getObserveTarget(container);

  // Setup observer
  observer = new MutationObserver((mutations) => {
    let shouldRun = false;
    for (const mutation of mutations) {
      if (mutation.type === "childList") {
        const target = mutation.target as HTMLElement;
        if (
          target.hasClass("textLayer") || 
          target.querySelector(".textLayer") || 
          target.hasClass("page") || 
          target.hasClass("repdf-page") ||
          target.querySelector(".page") ||
          target.querySelector(".repdf-page")
        ) {
          shouldRun = true;
          break;
        }
      } else if (mutation.type === "attributes") {
        const target = mutation.target as HTMLElement;
        if (
          target.hasClass("textLayer") ||
          target.hasClass("page") ||
          target.hasClass("repdf-page") ||
          target.closest(PAGE_SELECTOR)
        ) {
          shouldRun = true;
          break;
        }
      }
    }
    if (shouldRun) {
      runHighlighting();
    }
  });

  // Run immediately for already rendered pages
  runHighlighting();

  view.repdfObserver = observer;
  view.repdfResizeObserver = resizeObserver;
}
