export type ToolId =
  | "paraphraser"
  | "grammar"
  | "detector"
  | "humanizer"
  | "summarizer"
  | "translator"
  | "citation";

export type ParaphraseMode =
  | "Standard"
  | "Fluency"
  | "Natural"
  | "Formal"
  | "Academic"
  | "Simple"
  | "Creative"
  | "Expand"
  | "Shorten";

export interface WordSynonymEntry {
  word: string;
  alternatives: string[];
}

export interface GrammarIssue {
  id: string;
  original: string;
  suggestion: string;
  category: "Grammar" | "Spelling" | "Punctuation" | "Clarity";
  explanation: string;
  startIndex: number;
  endIndex: number;
}

export interface DetectorSentence {
  text: string;
  likelihood: "high" | "medium" | "low";
  reason: string;
}

export interface DetectorResult {
  aiProbability: number;
  verdict: string;
  summary: string;
  sentences: DetectorSentence[];
}

export type CitationStyle = "APA 7th" | "MLA 9th" | "Chicago 17th" | "Harvard" | "IEEE";
export type SourceType = "Website" | "Journal Article" | "Book" | "Video";

export interface SavedCitation {
  id: string;
  style: CitationStyle;
  sourceType: SourceType;
  fullCitation: string;
  inTextCitation: string;
  createdAt: number;
}

export interface HistoryItem {
  id: string;
  tool: ToolId;
  title: string;
  inputPreview: string;
  outputPreview: string;
  inputText: string;
  outputText: string;
  meta: string;
  createdAt: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  picture: string;
  provider: "email" | "google";
  createdAt: number;
}
