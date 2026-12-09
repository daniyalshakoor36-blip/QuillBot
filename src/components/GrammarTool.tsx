import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCheck,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { GrammarIssue, HistoryItem } from "../types/quill";
import { copyToClipboard, countWords, downloadTextFile } from "../utils/textDiff";

interface GrammarToolProps {
  onSaveHistory: (item: Omit<HistoryItem, "id" | "createdAt">) => void;
  restoredInput?: string;
  restoredOutput?: string;
  restoredNonce?: number;
}

const DIALECTS = ["English (US)", "English (UK)", "English (CA)", "English (AU)"];

const SAMPLE_DRAFT =
  "Their are several reasons why clear writing matter in professional communication. First, readers quickly loses focus when sentences contains grammatical errors or unnecessary filler words. Furthermore, consistent punctuation help ensure that your core message are understood accurately.";

export function GrammarTool({
  onSaveHistory,
  restoredInput,
  restoredOutput,
  restoredNonce,
}: GrammarToolProps) {
  const [text, setText] = useState("");
  const [dialect, setDialect] = useState("English (US)");
  const [issues, setIssues] = useState<GrammarIssue[]>([]);
  const [correctedText, setCorrectedText] = useState("");
  const [toneSummary, setToneSummary] = useState("");
  const [readabilityLevel, setReadabilityLevel] = useState("");
  const [hasChecked, setHasChecked] = useState(false);
  const [isEditing, setIsEditing] = useState(true);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (restoredNonce && restoredInput !== undefined) {
      setText(restoredInput);
      setCorrectedText(restoredOutput || "");
      setIssues([]);
      setHasChecked(false);
      setIsEditing(true);
      setErrorMsg("");
    }
  }, [restoredInput, restoredOutput, restoredNonce]);

  const wordCount = useMemo(() => countWords(text), [text]);

  const handleCheck = async () => {
    if (!text.trim()) {
      setErrorMsg("Enter or paste text to check grammar and spelling.");
      return;
    }
    setErrorMsg("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/grammar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, dialect }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Grammar check failed.");

      setIssues(data.issues || []);
      setCorrectedText(data.correctedText || text);
      setToneSummary(data.toneSummary || "Clear");
      setReadabilityLevel(data.readabilityLevel || "General");
      setHasChecked(true);
      setIsEditing((data.issues || []).length === 0);
      setSelectedIssueId(data.issues?.[0]?.id ?? null);

      onSaveHistory({
        tool: "grammar",
        title: `Grammar Check (${dialect})`,
        inputPreview: text.trim().slice(0, 90),
        outputPreview: (data.correctedText || text).trim().slice(0, 90),
        inputText: text,
        outputText: data.correctedText || text,
        meta: `${(data.issues || []).length} suggestions · ${countWords(text)} words`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unable to check grammar.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptIssue = (issue: GrammarIssue) => {
    const before = text.slice(0, issue.startIndex);
    const after = text.slice(issue.endIndex);
    const nextText = `${before}${issue.suggestion}${after}`;
    const delta = issue.suggestion.length - issue.original.length;

    setText(nextText);
    setIssues((prev) =>
      prev
        .filter((i) => i.id !== issue.id)
        .map((i) =>
          i.startIndex > issue.startIndex
            ? { ...i, startIndex: i.startIndex + delta, endIndex: i.endIndex + delta }
            : i
        )
    );
  };

  const handleDismissIssue = (id: string) => {
    setIssues((prev) => prev.filter((i) => i.id !== id));
  };

  const handleFixAll = () => {
    if (issues.length > 0) {
      // Apply only remaining issues from right to left so indices stay valid and dismissed issues stay ignored
      const sorted = [...issues].sort((a, b) => b.startIndex - a.startIndex);
      let nextText = text;
      for (const issue of sorted) {
        nextText =
          nextText.slice(0, issue.startIndex) +
          issue.suggestion +
          nextText.slice(issue.endIndex);
      }
      setText(nextText);
      setIssues([]);
      setSelectedIssueId(null);
      setIsEditing(true);
    } else if (correctedText) {
      setText(correctedText);
      setIssues([]);
      setIsEditing(true);
    }
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setText(clip);
        setHasChecked(false);
        setIssues([]);
        setIsEditing(true);
        setErrorMsg("");
      }
    } catch {
      setErrorMsg("Clipboard access denied. Please use Ctrl+V / Cmd+V directly.");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setText(reader.result);
        setHasChecked(false);
        setIssues([]);
        setIsEditing(true);
        setErrorMsg("");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleCopy = async () => {
    if (!text) return;
    if (await copyToClipboard(text)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const categoryColor = (cat: GrammarIssue["category"]) => {
    switch (cat) {
      case "Spelling":
        return "decoration-[#DC2626] bg-[#FEE2E2]/60 dark:bg-[#7F1D1D]/40 text-[#991B1B] dark:text-[#FCA5A5]";
      case "Punctuation":
        return "decoration-[#D97706] bg-[#FEF3C7]/60 dark:bg-[#78350F]/40 text-[#92400E] dark:text-[#FCD34D]";
      case "Clarity":
        return "decoration-[#2563EB] bg-[#DBEAFE]/60 dark:bg-[#1E3A8A]/40 text-[#1E40AF] dark:text-[#93C5FD]";
      default:
        return "decoration-[#E11D48] bg-[#FFE4E6]/60 dark:bg-[#881337]/40 text-[#9F1239] dark:text-[#FDA4AF]";
    }
  };

  const renderHighlightedText = () => {
    if (issues.length === 0) {
      return <span className="whitespace-pre-wrap">{text}</span>;
    }

    const parts: React.ReactNode[] = [];
    let cursor = 0;

    issues.forEach((issue) => {
      if (issue.startIndex > cursor) {
        parts.push(
          <span key={`plain-${cursor}`}>
            {text.slice(cursor, issue.startIndex)}
          </span>
        );
      }
      const isSelected = selectedIssueId === issue.id;
      parts.push(
        <button
          key={issue.id}
          type="button"
          onClick={() => setSelectedIssueId(issue.id)}
          className={`inline underline decoration-wavy decoration-2 underline-offset-4 rounded px-0.5 cursor-pointer ${categoryColor(
            issue.category
          )} ${isSelected ? "ring-2 ring-[#499557]" : ""}`}
        >
          {text.slice(issue.startIndex, issue.endIndex)}
        </button>
      );
      cursor = issue.endIndex;
    });

    if (cursor < text.length) {
      parts.push(<span key="plain-tail">{text.slice(cursor)}</span>);
    }
    return <div className="whitespace-pre-wrap">{parts}</div>;
  };

  return (
    <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden shadow-xs">
      {/* Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#161D25]">
        <div className="flex items-center gap-3">
          <select
            value={dialect}
            onChange={(e) => setDialect(e.target.value)}
            aria-label="English dialect"
            className="text-xs font-semibold text-[#1E242B] dark:text-[#EDF2F7] bg-white dark:bg-[#1C252F] border border-[#D8DFE5] dark:border-[#2C3744] rounded-md px-2.5 py-1.5 cursor-pointer"
          >
            {DIALECTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          {hasChecked && issues.length > 0 && (
            <button
              type="button"
              onClick={() => setIsEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-md border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#334155] dark:text-[#E2E8F0] cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? "Show Highlights" : "Edit Text"}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
          {hasChecked && (
            <>
              <span>Tone: {toneSummary}</span>
              <span aria-hidden="true">·</span>
              <span>{readabilityLevel}</span>
            </>
          )}
        </div>
      </div>

      {/* Main Split Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9EC] dark:divide-[#242D37]">
        {/* Editor / Highlight View (7 cols) */}
        <div className="lg:col-span-7 flex flex-col min-h-[400px]">
          <div className="relative flex-1 p-5">
            {isEditing || !hasChecked ? (
              <textarea
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (hasChecked) setHasChecked(false);
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isLoading) {
                    e.preventDefault();
                    handleCheck();
                  }
                }}
                placeholder="Write or paste your draft here to check grammar, spelling, punctuation, and clarity..."
                aria-label="Grammar checker editor"
                className="w-full h-full min-h-[300px] resize-none bg-transparent text-[15.5px] leading-[1.7] text-[#1E242B] dark:text-[#EDF2F7] placeholder:text-[#94A3B8] focus:outline-none quill-scroll"
              />
            ) : (
              <div className="min-h-[300px] text-[15.5px] leading-[1.75] text-[#1E242B] dark:text-[#EDF2F7] quill-scroll">
                {renderHighlightedText()}
              </div>
            )}

            {!text && (
              <div className="absolute left-5 bottom-6 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePaste}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1A222C] text-[#334155] dark:text-[#E2E8F0] hover:border-[#499557] hover:text-[#499557] cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setText(SAMPLE_DRAFT)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-[#F8FAFB] dark:bg-[#171E27] text-[#4A5568] dark:text-[#CBD5E1] hover:border-[#499557] hover:text-[#499557] cursor-pointer"
                >
                  <span>Try Sample With Errors</span>
                </button>
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#161D25]">
            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload .txt document"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A5568] dark:text-[#A0AEC0] hover:text-[#1E242B] dark:hover:text-white cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Upload</span>
              </button>
              {text && (
                <button
                  type="button"
                  onClick={() => {
                    setText("");
                    setIssues([]);
                    setCorrectedText("");
                    setToneSummary("");
                    setReadabilityLevel("");
                    setSelectedIssueId(null);
                    setErrorMsg("");
                    setHasChecked(false);
                    setIsEditing(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
              <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                {wordCount} words · {text.length} chars
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadTextFile("quillbot-proofread.txt", text)}
                disabled={!text}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#334155] dark:text-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!text}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#1E242B] dark:text-white disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#499557]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                onClick={handleCheck}
                disabled={isLoading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <>
                    <CheckCheck className="w-4 h-4" />
                    <span>Check Grammar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Suggestions Side Panel (5 cols) */}
        <div className="lg:col-span-5 flex flex-col bg-[#FCFDFD] dark:bg-[#10151B] min-h-[400px]">
          <div className="px-4 py-3 border-b border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between">
            <span className="text-xs font-semibold text-[#1E242B] dark:text-white">
              {hasChecked
                ? `${issues.length} ${issues.length === 1 ? "Suggestion" : "Suggestions"}`
                : "Proofreading Assistant"}
            </span>
            {issues.length > 0 && (
              <button
                type="button"
                onClick={handleFixAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#499557] hover:bg-[#3B8249] text-white cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Fix All ({issues.length})</span>
              </button>
            )}
          </div>

          <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[420px] quill-scroll">
            {errorMsg && (
              <div className="p-3 rounded-lg border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}

            {!hasChecked ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                <p className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Run Check Grammar to inspect your draft.
                </p>
                <p className="text-xs text-[#94A3B8] dark:text-[#64748B] mt-1">
                  Detects grammar, spelling, punctuation, and clarity fixes with one-click accept.
                </p>
              </div>
            ) : issues.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                <div className="w-10 h-10 rounded-full bg-[#DCFCE7] dark:bg-[#1B3B28] flex items-center justify-center text-[#15803D] dark:text-[#4ADE80] mb-3">
                  <Check className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-[#1E242B] dark:text-white">
                  Looks clean!
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] mt-1">
                  No grammar, spelling, or punctuation errors remain.
                </p>
              </div>
            ) : (
              issues.map((issue) => {
                const isSelected = selectedIssueId === issue.id;
                return (
                  <div
                    key={issue.id}
                    onClick={() => setSelectedIssueId(issue.id)}
                    className={`p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      isSelected
                        ? "border-[#499557] bg-white dark:bg-[#182029]"
                        : "border-[#E5E9EC] dark:border-[#242D37] bg-white dark:bg-[#131920] hover:border-[#CBD5E1]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] mb-1.5">
                      <span className="font-semibold text-[#1E242B] dark:text-[#EDF2F7]">
                        {issue.category}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDismissIssue(issue.id);
                        }}
                        className="text-xs hover:text-[#DC2626] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-sm mb-2">
                      <span className="line-through text-[#DC2626] dark:text-[#F87171]">
                        {issue.original}
                      </span>
                      <span aria-hidden="true" className="text-[#94A3B8]">
                        →
                      </span>
                      <span className="font-semibold text-[#15803D] dark:text-[#4ADE80]">
                        {issue.suggestion}
                      </span>
                    </div>

                    <p className="text-xs text-[#4A5568] dark:text-[#A0AEC0] leading-relaxed mb-2.5">
                      {issue.explanation}
                    </p>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAcceptIssue(issue);
                      }}
                      className="px-3 py-1 rounded-md text-xs font-semibold bg-[#499557] hover:bg-[#3B8249] text-white cursor-pointer"
                    >
                      Accept Fix
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
