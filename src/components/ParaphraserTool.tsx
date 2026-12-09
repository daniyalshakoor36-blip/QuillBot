import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Loader2,
  Lock,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import {
  HistoryItem,
  ParaphraseMode,
  WordSynonymEntry,
} from "../types/quill";
import {
  computeParaphraseTokens,
  copyToClipboard,
  countSentences,
  countWords,
  downloadTextFile,
  normalizeWord,
} from "../utils/textDiff";

interface ParaphraserToolProps {
  onSaveHistory: (item: Omit<HistoryItem, "id" | "createdAt">) => void;
  restoredInput?: string;
  restoredOutput?: string;
  restoredNonce?: number;
}

const MODES: ParaphraseMode[] = [
  "Standard",
  "Fluency",
  "Natural",
  "Formal",
  "Academic",
  "Simple",
  "Creative",
  "Expand",
  "Shorten",
];

const LANGUAGES = [
  "English (US)",
  "English (UK)",
  "English (CA)",
  "English (AU)",
  "Spanish",
  "French",
  "German",
];

const SAMPLES: Array<{ label: string; text: string }> = [
  {
    label: "Academic Essay",
    text: "Artificial intelligence is transforming modern research workflows by helping scholars synthesize large volumes of literature quickly. However, critical human oversight remains essential to verify methodology, interpret nuanced findings, and uphold ethical standards across peer-reviewed publications.",
  },
  {
    label: "Business Email",
    text: "Hi team, I wanted to follow up on our Q3 product roadmap discussion from yesterday. Please share your updated timeline estimates by Thursday afternoon so we can finalize engineering milestones before next week's stakeholder review.",
  },
  {
    label: "Blog Intro",
    text: "Writing clearly is one of the fastest ways to earn a reader's trust online. When sentences are concise and well-structured, complex ideas become effortless to follow and much more memorable.",
  },
];

interface ActivePopover {
  tokenIndex: number;
  word: string;
  cleanWord: string;
  sentence: string;
  synonyms: string[];
  loadingSynonyms: boolean;
  sentenceAlternatives: string[];
  loadingSentence: boolean;
}

export function ParaphraserTool({
  onSaveHistory,
  restoredInput,
  restoredOutput,
  restoredNonce,
}: ParaphraserToolProps) {
  const [inputText, setInputText] = useState("");
  const [outputText, setOutputText] = useState("");
  const [mode, setMode] = useState<ParaphraseMode>("Standard");
  const [language, setLanguage] = useState("English (US)");
  const [synonymLevel, setSynonymLevel] = useState<number>(2);
  const [frozenWords, setFrozenWords] = useState<string[]>([]);
  const [freezeDraft, setFreezeDraft] = useState("");
  const [showFreezeBar, setShowFreezeBar] = useState(false);

  const [wordSynonymsMap, setWordSynonymsMap] = useState<Record<string, string[]>>({});
  const [readabilityNote, setReadabilityNote] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [activePopover, setActivePopover] = useState<ActivePopover | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (restoredInput !== undefined) setInputText(restoredInput);
    if (restoredOutput !== undefined) setOutputText(restoredOutput);
    if (restoredNonce) {
      setErrorMsg("");
      setActivePopover(null);
    }
  }, [restoredInput, restoredOutput, restoredNonce]);

  useEffect(() => {
    if (activePopover && popoverRef.current) {
      popoverRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activePopover?.tokenIndex]);

  const tokens = useMemo(() => {
    if (!outputText) return [];
    return computeParaphraseTokens(inputText, outputText, frozenWords);
  }, [inputText, outputText, frozenWords]);

  const inputWords = useMemo(() => countWords(inputText), [inputText]);
  const outputWords = useMemo(() => countWords(outputText), [outputText]);
  const outputSentences = useMemo(() => countSentences(outputText), [outputText]);

  const handleParaphrase = async (overrideMode?: ParaphraseMode) => {
    const targetMode = overrideMode ?? mode;
    if (!inputText.trim()) {
      setErrorMsg("Enter or paste some text in the left editor first.");
      return;
    }

    setErrorMsg("");
    setActivePopover(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/paraphrase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: inputText,
          mode: targetMode,
          synonymLevel,
          frozenWords,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to paraphrase text.");
      }

      setOutputText(data.paraphrasedText || "");
      setReadabilityNote(data.readabilityNote || `${targetMode} mode`);

      const map: Record<string, string[]> = {};
      if (Array.isArray(data.wordSynonyms)) {
        (data.wordSynonyms as WordSynonymEntry[]).forEach((entry) => {
          if (entry.word && Array.isArray(entry.alternatives)) {
            map[normalizeWord(entry.word)] = entry.alternatives;
          }
        });
      }
      setWordSynonymsMap(map);

      onSaveHistory({
        tool: "paraphraser",
        title: `${targetMode} Paraphrase`,
        inputPreview: inputText.trim().slice(0, 90),
        outputPreview: (data.paraphrasedText || "").trim().slice(0, 90),
        inputText,
        outputText: data.paraphrasedText || "",
        meta: `${targetMode} · ${countWords(data.paraphrasedText || "")} words`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Paraphrase failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setInputText(clip);
        setErrorMsg("");
      }
    } catch {
      setErrorMsg("Clipboard access denied by browser. Please use Ctrl+V / Cmd+V directly.");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setInputText(reader.result);
        setErrorMsg("");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleCopy = async () => {
    if (!outputText) return;
    if (await copyToClipboard(outputText)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleAddFreezeWord = (wordToAdd: string) => {
    const trimmed = wordToAdd.trim();
    if (!trimmed) return;
    if (!frozenWords.some((w) => w.toLowerCase() === trimmed.toLowerCase())) {
      setFrozenWords((prev) => [...prev, trimmed]);
    }
    setFreezeDraft("");
  };

  const handleRemoveFreezeWord = (word: string) => {
    setFrozenWords((prev) => prev.filter((w) => w !== word));
  };

  const findContainingSentence = (fullText: string, tokenIndex: number): string => {
    const prefix = tokens
      .slice(0, tokenIndex + 1)
      .map((t) => t.text)
      .join("");
    const charPos = prefix.length - 1;
    const sentences = fullText.match(/[^.!?]+[.!?]*/g) || [fullText];
    let running = 0;
    for (const s of sentences) {
      running += s.length;
      if (charPos < running) return s.trim();
    }
    return fullText;
  };

  const handleWordClick = async (tokenIndex: number, rawToken: string, cleanWord: string) => {
    const sentence = findContainingSentence(outputText, tokenIndex);
    const cached = wordSynonymsMap[cleanWord] || [];

    setActivePopover({
      tokenIndex,
      word: rawToken,
      cleanWord,
      sentence,
      synonyms: cached,
      loadingSynonyms: cached.length === 0,
      sentenceAlternatives: [],
      loadingSentence: false,
    });

    if (cached.length === 0) {
      try {
        const res = await fetch("/api/synonyms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ word: cleanWord, sentence, mode }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.synonyms)) {
          setWordSynonymsMap((prev) => ({ ...prev, [cleanWord]: data.synonyms }));
          setActivePopover((prev) =>
            prev && prev.tokenIndex === tokenIndex
              ? { ...prev, synonyms: data.synonyms, loadingSynonyms: false }
              : prev
          );
        } else {
          setActivePopover((prev) =>
            prev && prev.tokenIndex === tokenIndex
              ? { ...prev, loadingSynonyms: false }
              : prev
          );
        }
      } catch {
        setActivePopover((prev) =>
          prev && prev.tokenIndex === tokenIndex
            ? { ...prev, loadingSynonyms: false }
            : prev
        );
      }
    }
  };

  const handleReplaceWord = (replacement: string) => {
    if (!activePopover) return;
    const targetToken = tokens[activePopover.tokenIndex];
    if (!targetToken) return;

    // Preserve leading/trailing punctuation and initial capitalization
    const match = targetToken.text.match(/^([^A-Za-z0-9]*)([A-Za-z0-9'-]+)([^A-Za-z0-9]*)$/);
    let formattedReplacement = replacement;
    if (match) {
      const [, lead, core, trail] = match;
      if (core[0] === core[0].toUpperCase()) {
        formattedReplacement =
          replacement.charAt(0).toUpperCase() + replacement.slice(1);
      }
      formattedReplacement = `${lead}${formattedReplacement}${trail}`;
    }

    const updated = tokens
      .map((t, idx) => (idx === activePopover.tokenIndex ? formattedReplacement : t.text))
      .join("");
    setOutputText(updated);
    setActivePopover(null);
  };

  const handleFetchSentenceAlternatives = async () => {
    if (!activePopover) return;
    setActivePopover((prev) => (prev ? { ...prev, loadingSentence: true } : null));
    try {
      const res = await fetch("/api/rephrase-sentence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sentence: activePopover.sentence,
          action: "rephrase",
          mode,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.alternatives)) {
        setActivePopover((prev) =>
          prev
            ? { ...prev, sentenceAlternatives: data.alternatives, loadingSentence: false }
            : null
        );
      } else {
        setActivePopover((prev) => (prev ? { ...prev, loadingSentence: false } : null));
      }
    } catch {
      setActivePopover((prev) => (prev ? { ...prev, loadingSentence: false } : null));
    }
  };

  const handleReplaceSentence = (newSentence: string) => {
    if (!activePopover) return;
    const updated = outputText.replace(activePopover.sentence, newSentence);
    setOutputText(updated);
    setActivePopover(null);
  };

  return (
    <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden shadow-xs">
      {/* Top Toolbar: Language, Modes & Synonym Slider */}
      <div className="px-4 py-2.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#161D25]">
        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar">
          {/* Language Select */}
          <label className="sr-only" htmlFor="paraphrase-lang">
            Language
          </label>
          <select
            id="paraphrase-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="text-xs font-semibold text-[#1E242B] dark:text-[#EDF2F7] bg-white dark:bg-[#1C252F] border border-[#D8DFE5] dark:border-[#2C3744] rounded-md px-2.5 py-1.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#499557]"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>

          {/* Modes Bar */}
          <div className="flex items-center gap-1" role="tablist" aria-label="Paraphrasing modes">
            <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] mr-1.5 whitespace-nowrap">
              Modes:
            </span>
            {MODES.map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setMode(m);
                    if (inputText.trim()) {
                      handleParaphrase(m);
                    }
                  }}
                  className={`relative px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 rounded-md transition-colors cursor-pointer ${
                    active
                      ? "text-[#499557] dark:text-[#6EE787] bg-[#ECFDF3] dark:bg-[#192F22]"
                      : "text-[#4A5568] dark:text-[#A0AEC0] hover:text-[#1E242B] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1E2732]"
                  }`}
                >
                  {m}
                  {active && (
                    <span className="absolute left-2 right-2 -bottom-[11px] h-[2px] bg-[#499557] dark:bg-[#6EE787]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Synonym Slider + Freeze Words Toggle */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8]" />
            <span className="text-xs font-medium text-[#4A5568] dark:text-[#A0AEC0] whitespace-nowrap">
              Synonyms
            </span>
            <input
              type="range"
              min={1}
              max={4}
              step={1}
              value={synonymLevel}
              onChange={(e) => setSynonymLevel(Number(e.target.value))}
              aria-label="Synonym intensity"
              className="w-20 accent-[#499557] cursor-pointer"
            />
            <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] w-6">
              {synonymLevel}/4
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowFreezeBar((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showFreezeBar || frozenWords.length > 0
                ? "bg-[#ECFDF3] dark:bg-[#192F22] border-[#499557]/40 text-[#2E6F3A] dark:text-[#6EE787]"
                : "bg-white dark:bg-[#1C252F] border-[#D8DFE5] dark:border-[#2C3744] text-[#4A5568] dark:text-[#CBD5E1]"
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Freeze{frozenWords.length > 0 ? ` (${frozenWords.length})` : ""}</span>
          </button>
        </div>
      </div>

      {/* Optional Freeze Words Input Bar */}
      {(showFreezeBar || frozenWords.length > 0) && (
        <div className="px-4 py-2 bg-[#F8FAFB] dark:bg-[#10151B] border-b border-[#E5E9EC] dark:border-[#242D37] flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#4A5568] dark:text-[#A0AEC0]">
            Frozen terms (preserved verbatim):
          </span>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAddFreezeWord(freezeDraft);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={freezeDraft}
              onChange={(e) => setFreezeDraft(e.target.value)}
              placeholder="Add word or phrase..."
              className="text-xs px-2.5 py-1 rounded-md bg-white dark:bg-[#1C252F] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#499557] w-44"
            />
            <button
              type="submit"
              className="text-xs font-semibold px-2.5 py-1 rounded-md bg-[#499557] text-white hover:bg-[#3B8249] cursor-pointer"
            >
              Lock
            </button>
          </form>
          {frozenWords.map((fw) => (
            <button
              key={fw}
              type="button"
              onClick={() => handleRemoveFreezeWord(fw)}
              title="Remove frozen word"
              className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded bg-[#DCFCE7] dark:bg-[#1B3B28] text-[#166534] dark:text-[#86EFAC] cursor-pointer"
            >
              <span>{fw}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}

      {/* Dual-Pane Side-by-Side Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9EC] dark:divide-[#242D37]">
        {/* Left Input Pane */}
        <div className="flex flex-col min-h-[380px]">
          <div className="relative flex-1 p-5">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isLoading) {
                  e.preventDefault();
                  handleParaphrase();
                }
              }}
              placeholder="Enter or paste your text here to rewrite, refine, or simplify..."
              aria-label="Original text input"
              className="w-full h-full min-h-[280px] resize-none bg-transparent text-[15.5px] leading-[1.7] text-[#1E242B] dark:text-[#EDF2F7] placeholder:text-[#94A3B8] focus:outline-none quill-scroll"
            />

            {/* Empty-state quick actions inside input canvas (QuillBot signature) */}
            {!inputText && (
              <div className="absolute inset-x-5 bottom-6 flex flex-wrap items-center gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={handlePaste}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1A222C] text-[#334155] dark:text-[#E2E8F0] hover:border-[#499557] hover:text-[#499557] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste Text</span>
                </button>
                {SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => setInputText(sample.text)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[#E5E9EC] dark:border-[#242D37] bg-[#F8FAFB] dark:bg-[#171E27] text-[#4A5568] dark:text-[#A0AEC0] hover:border-[#499557] hover:text-[#499557] transition-colors cursor-pointer"
                  >
                    <span>Try {sample.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Left Footer Controls */}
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
              {inputText && (
                <button
                  type="button"
                  onClick={() => {
                    setInputText("");
                    setOutputText("");
                    setReadabilityNote("");
                    setWordSynonymsMap({});
                    setActivePopover(null);
                    setErrorMsg("");
                  }}
                  title="Clear text"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
              <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                {inputWords} {inputWords === 1 ? "word" : "words"} · {inputText.length} chars
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleParaphrase()}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#499557]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Paraphrasing...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>{outputText ? "Rephrase" : "Paraphrase"}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Output Pane */}
        <div className="flex flex-col min-h-[380px] relative bg-[#FCFDFD] dark:bg-[#10151B]">
          <div className="flex-1 p-5 overflow-y-auto quill-scroll">
            {errorMsg ? (
              <div className="p-4 rounded-lg border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-sm text-[#991B1B] dark:text-[#FCA5A5]">
                {errorMsg}
              </div>
            ) : isLoading && !outputText ? (
              <div className="space-y-3 animate-pulse">
                <div className="h-4 bg-[#E2E8F0] dark:bg-[#242D37] rounded w-11/12" />
                <div className="h-4 bg-[#E2E8F0] dark:bg-[#242D37] rounded w-full" />
                <div className="h-4 bg-[#E2E8F0] dark:bg-[#242D37] rounded w-4/5" />
                <div className="h-4 bg-[#E2E8F0] dark:bg-[#242D37] rounded w-9/12" />
              </div>
            ) : outputText ? (
              <div className="text-[15.5px] leading-[1.75] text-[#1E242B] dark:text-[#EDF2F7] whitespace-pre-wrap">
                {tokens.map((token, idx) => {
                  if (!token.isWord) {
                    return <span key={idx}>{token.text}</span>;
                  }
                  const isSelected = activePopover?.tokenIndex === idx;
                  const colorClass =
                    token.status === "frozen"
                      ? "text-[#15803D] dark:text-[#4ADE80] font-medium underline decoration-[#16A34A]/40 decoration-dotted underline-offset-4"
                      : token.status === "changed"
                      ? "text-[#C2410C] dark:text-[#FB923C] hover:bg-[#FFEDD5] dark:hover:bg-[#431407]/50"
                      : "hover:bg-[#E2E8F0]/70 dark:hover:bg-[#242D37]";

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        handleWordClick(idx, token.text, token.cleanWord)
                      }
                      className={`inline text-left rounded px-0.5 -mx-0.5 transition-colors cursor-pointer ${colorClass} ${
                        isSelected ? "ring-2 ring-[#499557] bg-[#ECFDF3] dark:bg-[#192F22]" : ""
                      }`}
                    >
                      {token.text}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
                <p className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Your paraphrased text will appear here.
                </p>
                <p className="text-xs text-[#94A3B8] dark:text-[#64748B] mt-1.5 max-w-xs">
                  Click any word in the output to swap contextual synonyms, freeze key terms, or rephrase whole sentences.
                </p>
              </div>
            )}

            {/* Interactive Word Synonym & Sentence Rephrase Popover */}
            {activePopover && (
              <div
                ref={popoverRef}
                className="mt-4 p-4 rounded-xl bg-white dark:bg-[#182029] border border-[#D8DFE5] dark:border-[#2C3744] shadow-lg"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#E5E9EC] dark:border-[#242D37]">
                  <div className="text-xs">
                    <span className="text-[#64748B] dark:text-[#94A3B8]">Synonyms for </span>
                    <span className="font-semibold text-[#1E242B] dark:text-white">
                      "{activePopover.cleanWord}"
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleAddFreezeWord(activePopover.cleanWord);
                        setActivePopover(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded bg-[#ECFDF3] dark:bg-[#192F22] text-[#15803D] dark:text-[#6EE787] cursor-pointer"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Freeze</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePopover(null)}
                      aria-label="Close synonym menu"
                      className="text-[#64748B] hover:text-[#1E242B] dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {activePopover.loadingSynonyms ? (
                  <div className="flex items-center gap-2 text-xs text-[#64748B] py-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#499557]" />
                    <span>Finding contextual synonyms...</span>
                  </div>
                ) : activePopover.synonyms.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {activePopover.synonyms.map((syn) => (
                      <button
                        key={syn}
                        type="button"
                        onClick={() => handleReplaceWord(syn)}
                        className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#F1F5F9] dark:bg-[#232D3B] text-[#1E242B] dark:text-[#E2E8F0] hover:bg-[#499557] hover:text-white transition-colors cursor-pointer"
                      >
                        {syn}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    No direct single-word synonyms available for this token.
                  </p>
                )}

                {/* Sentence-level rephrase inside popover */}
                <div className="mt-3 pt-3 border-t border-[#E5E9EC] dark:border-[#242D37]">
                  <button
                    type="button"
                    onClick={handleFetchSentenceAlternatives}
                    disabled={activePopover.loadingSentence}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#499557] dark:text-[#6EE787] hover:underline cursor-pointer"
                  >
                    {activePopover.loadingSentence ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Wand2 className="w-3.5 h-3.5" />
                    )}
                    <span>Rephrase entire sentence</span>
                  </button>

                  {activePopover.sentenceAlternatives.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {activePopover.sentenceAlternatives.map((alt, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleReplaceSentence(alt)}
                          className="w-full text-left p-2 rounded-lg text-xs leading-relaxed bg-[#F8FAFB] dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] hover:border-[#499557] text-[#1E242B] dark:text-[#EDF2F7] transition-colors cursor-pointer"
                        >
                          {alt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Output Footer */}
          <div className="px-4 py-3 border-t border-[#E5E9EC] dark:border-[#242D37] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#161D25]">
            <div className="flex items-center gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
              <span className="font-mono tabular-nums">
                {outputWords} {outputWords === 1 ? "word" : "words"} · {outputSentences}{" "}
                {outputSentences === 1 ? "sentence" : "sentences"}
              </span>
              {readabilityNote && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{readabilityNote}</span>
                </>
              )}
              {outputText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#C2410C] dark:text-[#FB923C] font-medium">
                    Changed
                  </span>
                  {frozenWords.length > 0 && (
                    <span className="text-[#15803D] dark:text-[#4ADE80] font-medium">
                      Frozen
                    </span>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadTextFile(`quillbot-${mode.toLowerCase()}.txt`, outputText)}
                disabled={!outputText}
                title="Download .txt"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#334155] dark:text-[#E2E8F0] hover:border-[#499557] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!outputText}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#1E242B] dark:text-white hover:border-[#499557] disabled:opacity-40 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#499557]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
