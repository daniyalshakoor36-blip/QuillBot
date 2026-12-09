import { useEffect, useMemo, useState } from "react";
import { Check, ClipboardPaste, Copy, Download, FileText, Loader2, Trash2 } from "lucide-react";
import { HistoryItem } from "../types/quill";
import { copyToClipboard, countWords, downloadTextFile } from "../utils/textDiff";

interface SummarizerToolProps {
  onSaveHistory: (item: Omit<HistoryItem, "id" | "createdAt">) => void;
  restoredInput?: string;
  restoredOutput?: string;
  restoredNonce?: number;
}

const SAMPLE_ARTICLE =
  "Remote and hybrid work models have permanently reshaped urban commercial real estate and employee productivity metrics over the past five years. Companies that invest in asynchronous documentation, clear outcome-based expectations, and intentional quarterly offsites consistently report higher retention and lower burnout compared with firms enforcing rigid five-day commutes. Meanwhile, mid-sized cities with reliable fiber broadband and lower housing costs have experienced sustained talent inflows, prompting municipal leaders to modernize transit and mixed-use zoning laws to accommodate distributed professionals.";

export function SummarizerTool({
  onSaveHistory,
  restoredInput,
  restoredOutput,
  restoredNonce,
}: SummarizerToolProps) {
  const [inputText, setInputText] = useState("");
  const [format, setFormat] = useState<"bullets" | "paragraph">("bullets");
  const [length, setLength] = useState<"short" | "medium" | "long">("medium");
  const [keywords, setKeywords] = useState("");
  const [paragraph, setParagraph] = useState("");
  const [bullets, setBullets] = useState<string[]>([]);
  const [keyTakeaway, setKeyTakeaway] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (restoredNonce) {
      if (restoredInput !== undefined) setInputText(restoredInput);
      if (restoredOutput !== undefined) {
        const lines = restoredOutput
          .split("\n")
          .map((l) => l.replace(/^[•*-]\s*/, "").trim())
          .filter(Boolean);
        if (restoredOutput.trim().startsWith("•") && lines.length > 0) {
          setFormat("bullets");
          setBullets(lines);
          setParagraph("");
        } else {
          setFormat("paragraph");
          setParagraph(restoredOutput);
          setBullets([]);
        }
      }
      setKeyTakeaway("");
      setErrorMsg("");
    }
  }, [restoredInput, restoredOutput, restoredNonce]);

  const inputWords = useMemo(() => countWords(inputText), [inputText]);

  const activeOutputText = useMemo(() => {
    if (format === "bullets") {
      return bullets.map((b) => `• ${b}`).join("\n");
    }
    return paragraph;
  }, [format, bullets, paragraph]);

  const outputWords = useMemo(() => countWords(activeOutputText), [activeOutputText]);

  const reductionPct = useMemo(() => {
    if (!inputWords || !outputWords || outputWords >= inputWords) return 0;
    return Math.round(((inputWords - outputWords) / inputWords) * 100);
  }, [inputWords, outputWords]);

  const handleSummarize = async () => {
    if (!inputText.trim()) {
      setErrorMsg("Paste an article, report, or notes to summarize.");
      return;
    }
    setErrorMsg("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText, format, length, keywords }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Summarization failed.");

      setParagraph(data.paragraph || "");
      setBullets(data.bullets || []);
      setKeyTakeaway(data.keyTakeaway || "");

      const savedOut =
        format === "bullets"
          ? (data.bullets || []).map((b: string) => `• ${b}`).join("\n")
          : data.paragraph || "";

      onSaveHistory({
        tool: "summarizer",
        title: `${format === "bullets" ? "Key Sentences" : "Paragraph"} Summary`,
        inputPreview: inputText.trim().slice(0, 90),
        outputPreview: savedOut.slice(0, 90),
        inputText,
        outputText: savedOut,
        meta: `${length} · ${countWords(savedOut)} words`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Summarization failed.");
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
      setErrorMsg("Clipboard access denied. Please use Ctrl+V / Cmd+V directly.");
    }
  };

  const handleCopy = async () => {
    if (!activeOutputText) return;
    if (await copyToClipboard(activeOutputText)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden shadow-xs">
      {/* Toolbar */}
      <div className="px-4 py-2.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex flex-wrap items-center justify-between gap-4 bg-[#FAFBFD] dark:bg-[#161D25]">
        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 rounded-lg bg-[#EEF2F6] dark:bg-[#1E2732]">
            <button
              type="button"
              onClick={() => setFormat("bullets")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                format === "bullets"
                  ? "bg-white dark:bg-[#131920] text-[#499557] dark:text-[#6EE787] shadow-xs"
                  : "text-[#4A5568] dark:text-[#A0AEC0]"
              }`}
            >
              Key Sentences
            </button>
            <button
              type="button"
              onClick={() => setFormat("paragraph")}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                format === "paragraph"
                  ? "bg-white dark:bg-[#131920] text-[#499557] dark:text-[#6EE787] shadow-xs"
                  : "text-[#4A5568] dark:text-[#A0AEC0]"
              }`}
            >
              Paragraph
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#4A5568] dark:text-[#A0AEC0]">
              Length:
            </span>
            {(["short", "medium", "long"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLength(lvl)}
                className={`px-2.5 py-1 rounded text-xs font-semibold capitalize cursor-pointer ${
                  length === lvl
                    ? "bg-[#ECFDF3] dark:bg-[#192F22] text-[#499557] dark:text-[#6EE787]"
                    : "text-[#64748B] hover:text-[#1E242B] dark:hover:text-white"
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder="Focus keywords (optional)"
            className="text-xs px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1C252F] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white w-44 focus:outline-none focus:ring-1 focus:ring-[#499557]"
          />
        </div>
      </div>

      {/* Split Panes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9EC] dark:divide-[#242D37]">
        <div className="flex flex-col min-h-[380px]">
          <div className="relative flex-1 p-5">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isLoading) {
                  e.preventDefault();
                  handleSummarize();
                }
              }}
              placeholder="Paste an article, paper, or meeting notes to distill the key points..."
              aria-label="Text to summarize"
              className="w-full h-full min-h-[280px] resize-none bg-transparent text-[15.5px] leading-[1.7] text-[#1E242B] dark:text-[#EDF2F7] placeholder:text-[#94A3B8] focus:outline-none quill-scroll"
            />
            {!inputText && (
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
                  onClick={() => setInputText(SAMPLE_ARTICLE)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-[#F8FAFB] dark:bg-[#171E27] text-[#4A5568] dark:text-[#CBD5E1] hover:border-[#499557] hover:text-[#499557] cursor-pointer"
                >
                  Try Sample Article
                </button>
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between bg-[#FAFBFD] dark:bg-[#161D25]">
            <div className="flex items-center gap-3">
              {inputText && (
                <button
                  type="button"
                  onClick={() => {
                    setInputText("");
                    setParagraph("");
                    setBullets([]);
                    setKeyTakeaway("");
                    setErrorMsg("");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
              <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                {inputWords} words
              </span>
            </div>

            <button
              type="button"
              onClick={handleSummarize}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white transition-colors cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Summarizing...</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  <span>Summarize</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-col min-h-[380px] bg-[#FCFDFD] dark:bg-[#10151B]">
          <div className="flex-1 p-5 overflow-y-auto quill-scroll">
            {errorMsg ? (
              <div className="p-3.5 rounded-lg border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                {errorMsg}
              </div>
            ) : activeOutputText ? (
              <div className="space-y-4">
                {keyTakeaway && (
                  <div className="p-3.5 rounded-lg bg-[#ECFDF3] dark:bg-[#192F22] border border-[#499557]/25">
                    <div className="text-xs font-semibold text-[#2E6F3A] dark:text-[#6EE787] mb-1">
                      Core Takeaway
                    </div>
                    <p className="text-sm font-medium text-[#1E242B] dark:text-white leading-relaxed">
                      {keyTakeaway}
                    </p>
                  </div>
                )}

                {format === "bullets" ? (
                  <ul className="space-y-2.5 text-[15px] leading-relaxed text-[#1E242B] dark:text-[#EDF2F7] list-disc pl-5">
                    {bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[15.5px] leading-[1.75] text-[#1E242B] dark:text-[#EDF2F7] whitespace-pre-wrap">
                    {paragraph}
                  </p>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                <p className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Your summary will appear here.
                </p>
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between bg-[#FAFBFD] dark:bg-[#161D25]">
            <div className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
              {outputWords} words
              {reductionPct > 0 && ` · ${reductionPct}% shorter`}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadTextFile("quillbot-summary.txt", activeOutputText)}
                disabled={!activeOutputText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#334155] dark:text-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!activeOutputText}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#1E242B] dark:text-white disabled:opacity-40 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#499557]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
