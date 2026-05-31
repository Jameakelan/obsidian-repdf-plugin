import { LabelPreset } from "./types";

export const defaultChapterPresets: LabelPreset[] = [
  { id: "ch_intro", key: "chapter", value: "introduction", label: "Introduction", color: "#FACC15" },
  { id: "ch_lit_review", key: "chapter", value: "literature_review", label: "Literature Review", color: "#C084FC" },
  { id: "ch_theory", key: "chapter", value: "theoretical_framework", label: "Theoretical Framework", color: "#A78BFA" },
  { id: "ch_method", key: "chapter", value: "methodology", label: "Methodology", color: "#60A5FA" },
  { id: "ch_dataset", key: "chapter", value: "dataset", label: "Dataset", color: "#22D3EE" },
  { id: "ch_experiment", key: "chapter", value: "experiment", label: "Experiment", color: "#818CF8" },
  { id: "ch_results", key: "chapter", value: "results", label: "Results", color: "#4ADE80" },
  { id: "ch_discussion", key: "chapter", value: "discussion", label: "Discussion", color: "#FB923C" },
  { id: "ch_limitation", key: "chapter", value: "limitation", label: "Limitation", color: "#F87171" },
  { id: "ch_gap", key: "chapter", value: "research_gap", label: "Research Gap", color: "#B91C1C" },
  { id: "ch_future", key: "chapter", value: "future_work", label: "Future Work", color: "#9CA3AF" },
  { id: "ch_conclusion", key: "chapter", value: "conclusion", label: "Conclusion", color: "#94A3B8" }
];

export const defaultPurposePresets: LabelPreset[] = [
  { id: "pr_evidence", key: "purpose", value: "evidence", label: "Evidence", color: "#94A3B8" },
  { id: "pr_quote", key: "purpose", value: "quote", label: "Quote", color: "#F472B6" },
  { id: "pr_paraphrase", key: "purpose", value: "paraphrase", label: "Paraphrase", color: "#F59E0B" },
  { id: "pr_definition", key: "purpose", value: "definition", label: "Definition", color: "#10B981" },
  { id: "pr_statistic", key: "purpose", value: "statistic", label: "Statistic", color: "#06B6D4" },
  { id: "pr_contrast", key: "purpose", value: "contrast", label: "Contrast", color: "#EF4444" },
  { id: "pr_gap", key: "purpose", value: "gap", label: "Gap", color: "#8B5CF6" },
  { id: "pr_implication", key: "purpose", value: "implication", label: "Implication", color: "#3B82F6" }
];

export const defaultPresets: LabelPreset[] = [
  ...defaultChapterPresets,
  ...defaultPurposePresets
];
