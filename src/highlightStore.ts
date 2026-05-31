import { PdfHighlight } from "./types";

let globalHighlights: PdfHighlight[] = [];
const listeners = new Set<(highlights: PdfHighlight[]) => void>();

/**
 * Sets the global state highlights.
 */
export function setGlobalHighlights(highlights: PdfHighlight[]) {
  globalHighlights = highlights.map((hl: any) => {
    const note = hl.note || hl.researchNote || hl.annotationNote;
    const newHl = { ...hl };
    if (note !== undefined) {
      newHl.note = note;
    }
    delete newHl.researchNote;
    delete newHl.annotationNote;
    return newHl;
  });
  notify();
}

/**
 * Retrieves the global state highlights.
 */
export function getGlobalHighlights(): PdfHighlight[] {
  return globalHighlights;
}

/**
 * Subscribes to highlight store updates.
 */
export function subscribe(listener: (highlights: PdfHighlight[]) => void) {
  listeners.add(listener);
  // Emit current state immediately to the new subscriber
  listener(globalHighlights);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Notifies all subscribers of store changes.
 */
function notify() {
  listeners.forEach((l) => l(globalHighlights));
}

/**
 * Adds a highlight to the store.
 */
export function addHighlight(
  newHighlight: Omit<PdfHighlight, "id" | "createdAt" | "updatedAt"> & { id?: string }
): PdfHighlight {
  const id = newHighlight.id || `hl_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const now = new Date().toISOString();
  const highlight: PdfHighlight = {
    ...newHighlight,
    id,
    createdAt: now,
    updatedAt: now
  };
  globalHighlights = [...globalHighlights, highlight];
  notify();
  return highlight;
}

/**
 * Updates a highlight in the store.
 */
export function updateHighlight(
  id: string,
  updates: Partial<Omit<PdfHighlight, "id" | "createdAt" | "updatedAt">>
): void {
  const now = new Date().toISOString();
  globalHighlights = globalHighlights.map((hl) => {
    if (hl.id === id) {
      return {
        ...hl,
        ...updates,
        updatedAt: now
      };
    }
    return hl;
  });
  notify();
}

/**
 * Deletes a highlight from the store by ID.
 */
export function deleteHighlight(id: string): void {
  globalHighlights = globalHighlights.filter((hl) => hl.id !== id);
  notify();
}

/**
 * Lists highlights associated with a specific PDF path.
 */
export function getHighlightsByPdf(pdfPath: string): PdfHighlight[] {
  return globalHighlights.filter((hl) => hl.pdfPath === pdfPath);
}

/**
 * Filters a list of highlights by multiple parameters (chapter, purpose, topic, color, page range, search text).
 */
export function filterHighlights(
  highlights: PdfHighlight[],
  filters: {
    chapter?: string[];
    purpose?: string[];
    topic?: string[];
    color?: string[];
    pageFrom?: number;
    pageTo?: number;
    searchQuery?: string;
  }
): PdfHighlight[] {
  return highlights.filter((hl) => {
    // 1. Chapter filter (exact match with labels.chapter)
    if (filters.chapter && filters.chapter.length > 0) {
      if (!hl.labels.chapter || !filters.chapter.includes(hl.labels.chapter)) {
        return false;
      }
    }

    // 2. Purpose filter (exact match with labels.purpose)
    if (filters.purpose && filters.purpose.length > 0) {
      if (!hl.labels.purpose || !filters.purpose.includes(hl.labels.purpose)) {
        return false;
      }
    }

    // 3. Topic filter (exact match with labels.topic)
    if (filters.topic && filters.topic.length > 0) {
      if (!hl.labels.topic || !filters.topic.includes(hl.labels.topic)) {
        return false;
      }
    }

    // 4. Color filter
    if (filters.color && filters.color.length > 0) {
      if (!filters.color.includes(hl.color)) {
        return false;
      }
    }

    // 5. Page From filter
    if (filters.pageFrom !== undefined) {
      if (hl.page < filters.pageFrom) {
        return false;
      }
    }

    // 6. Page To filter
    if (filters.pageTo !== undefined) {
      if (hl.page > filters.pageTo) {
        return false;
      }
    }

    // 7. Text Search Query filter
    if (filters.searchQuery && filters.searchQuery.trim().length > 0) {
      const query = filters.searchQuery.toLowerCase();
      const textMatch = hl.text.toLowerCase().includes(query);
      const noteMatch = hl.note ? hl.note.toLowerCase().includes(query) : false;
      
      // Check labels keys/values
      const labelMatch = Object.entries(hl.labels).some(
        ([k, v]) => k.toLowerCase().includes(query) || v.toLowerCase().includes(query)
      );

      if (!textMatch && !noteMatch && !labelMatch) {
        return false;
      }
    }

    return true;
  });
}
