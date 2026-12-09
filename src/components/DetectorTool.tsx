import { useMemo, useState } from "react";
import { ClipboardPaste, Loader2, ScanSearch, Trash2 } from "lucide-react";
import { DetectorResult, HistoryItem } from "../types/quill";
import { countWords } from "../utils/textDiff";

interface DetectorToolProps {
  onSaveHistory: (item: Omit<HistoryItem, "id" | "createdAt">) => void;
  onSendToHumanizer: (text: string) => void;
}

const SAMPLE_AI_TEXT =
  "In today's rapidly evolving digital landscape, artificial intelligence plays a pivotal role in transforming organizational workflows. Furthermore, the integration of automated solutions enables enterprises to optimize productivity while maintaining consistent operational standards. Consequently, adopting these technologies has become imperative for long-term competitive advantage.";

export function DetectorTool({
  onSaveHistory,
  onSendToHumanizer,
}: DetectorToolProps) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<DetectorResult | null>(null);
  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const words = useMemo(() => countWords(text), [text]);

  const handleAnalyze = async () => {
    if (words < 15) {
      setErrorMsg("Enter at least 15 words for an accurate stylistic AI detection scan.");
      return;
    }
    setErrorMsg("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/ai-detector", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed.");

      setResult(data);
      setSelectedSentenceIdx(0);

      onSaveHistory({
        tool: "detector",
        title: `AI Scan · ${data.aiProbability}% AI`,
        inputPreview: text.trim().slice(0, 90),
        outputPreview: `${data.verdict} — ${data.summary}`,
        inputText: text,
        outputText: data.summary || "",
        meta: `${data.aiProbability}% AI likelihood · ${words} words`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI detection failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const likelihoodStyle = (level: string) => {
    if (level === "high") {
      return "bg-[#FEF3C7] dark:bg-[#78350F]/40 text-[#92400E] dark:text-[#FCD34D] border-b-2 border-[#D97706]";
    }
    if (level === "medium") {
      return "bg-[#FFEDD5]/70 dark:bg-[#431407]/40 text-[#9A3412] dark:text-[#FDBA74] border-b-2 border-[#F97316]";
    }
    return "hover:bg-[#F1F5F9] dark:hover:bg-[#1E2732]";
  };

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setText(clip);
        setErrorMsg("");
      }
    } catch {
      setErrorMsg("Clipboard access denied. Please use Ctrl+V / Cmd+V directly.");
    }
  };

  const scoreTone = (pct: number) => {
    if (pct >= 65) {
      return {
        text: "text-[#DC2626] dark:text-[#F87171]",
        bar: "bg-[#DC2626]",
      };
    }
    if (pct >= 30) {
      return {
        text: "text-[#D97706] dark:text-[#FBBF24]",
        bar: "bg-[#D97706]",
      };
    }
    return {
      text: "text-[#16A34A] dark:text-[#4ADE80]",
      bar: "bg-[#499557]",
    };
  };

  return (
    <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden shadow-xs">
      <div className="px-4 py-2.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between bg-[#FAFBFD] dark:bg-[#161D25]">
        <span className="text-xs font-semibold text-[#1E242B] dark:text-white">
          AI Content Detector
        </span>
        <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
          Sentence-level stylometric analysis
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9EC] dark:divide-[#242D37]">
        {/* Input (7 cols) */}
        <div className="lg:col-span-7 flex flex-col min-h-[390px]">
          <div className="relative flex-1 p-5">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isLoading) {
                  e.preventDefault();
                  handleAnalyze();
                }
              }}
              placeholder="Paste an essay, article, or draft (minimum 15 words) to inspect AI vs. human writing patterns..."
              aria-label="Text to analyze for AI writing"
              className="w-full h-full min-h-[290px] resize-none bg-transparent text-[15.5px] leading-[1.7] text-[#1E242B] dark:text-[#EDF2F7] placeholder:text-[#94A3B8] focus:outline-none quill-scroll"
            />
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
                  onClick={() => setText(SAMPLE_AI_TEXT)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-[#F8FAFB] dark:bg-[#171E27] text-[#4A5568] dark:text-[#CBD5E1] hover:border-[#499557] hover:text-[#499557] cursor-pointer"
                >
                  Try Sample Text
                </button>
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#161D25]">
            <div className="flex items-center gap-3">
              {text && (
                <button
                  type="button"
                  onClick={() => {
                    setText("");
                    setResult(null);
                    setErrorMsg("");
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
              <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                {words} words (min 15)
              </span>
            </div>

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Scanning...</span>
                </>
              ) : (
                <>
                  <ScanSearch className="w-4 h-4" />
                  <span>Detect AI</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Results Panel (5 cols) */}
        <div className="lg:col-span-5 flex flex-col bg-[#FCFDFD] dark:bg-[#10151B] min-h-[390px] p-5">
          {errorMsg ? (
            <div className="p-3.5 rounded-lg border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
              {errorMsg}
            </div>
          ) : result ? (
            <div className="flex flex-col h-full justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E5E9EC] dark:border-[#242D37]">
                  <div>
                    <div className="text-3xl font-bold font-mono tabular-nums text-[#1E242B] dark:text-white">
                      {result.aiProbability}%
                    </div>
                    <div className={`text-xs font-semibold mt-0.5 ${scoreTone(result.aiProbability).text}`}>
                      {result.verdict}
                    </div>
                  </div>
                  <div className="w-28 h-2.5 rounded-full bg-[#E2E8F0] dark:bg-[#242D37] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${scoreTone(result.aiProbability).bar}`}
                      style={{ width: `${result.aiProbability}%` }}
                    />
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#4A5568] dark:text-[#A0AEC0] mt-3">
                  {result.summary}
                </p>

                {/* Highlighted sentences */}
                {result.sentences && result.sentences.length > 0 && (
                  <div className="mt-4">
                    <div className="text-xs font-semibold text-[#1E242B] dark:text-white mb-2">
                      Sentence Breakdown (click a sentence to inspect):
                    </div>
                    <div className="p-3.5 rounded-lg border border-[#E5E9EC] dark:border-[#242D37] bg-white dark:bg-[#131920] text-sm leading-relaxed space-y-1 max-h-48 overflow-y-auto quill-scroll">
                      {result.sentences.map((s, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedSentenceIdx(idx)}
                          className={`inline text-left rounded px-1 py-0.5 mr-1 cursor-pointer transition-colors ${likelihoodStyle(
                            s.likelihood
                          )} ${selectedSentenceIdx === idx ? "ring-1 ring-[#499557]" : ""}`}
                        >
                          {s.text}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedSentenceIdx !== null && result.sentences[selectedSentenceIdx] && (
                  <div className="mt-3 p-3 rounded-lg bg-[#F8FAFB] dark:bg-[#161D25] border border-[#E5E9EC] dark:border-[#242D37] text-xs">
                    <span className="font-semibold text-[#1E242B] dark:text-white capitalize">
                      {result.sentences[selectedSentenceIdx].likelihood} AI predictability:{" "}
                    </span>
                    <span className="text-[#4A5568] dark:text-[#A0AEC0]">
                      {result.sentences[selectedSentenceIdx].reason}
                    </span>
                  </div>
                )}
              </div>

              {result.aiProbability >= 40 && (
                <button
                  type="button"
                  onClick={() => onSendToHumanizer(text)}
                  className="w-full py-2 px-4 rounded-lg text-xs font-semibold border border-[#499557] text-[#499557] dark:text-[#6EE787] hover:bg-[#ECFDF3] dark:hover:bg-[#192F22] transition-colors cursor-pointer"
                >
                  Open This Text in AI Humanizer →
                </button>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <p className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
                Paste text on the left and click Detect AI.
              </p>
              <p className="text-xs text-[#94A3B8] dark:text-[#64748B] mt-1">
                Inspects repetitive transitions, uniform cadence, and syntactic predictability.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
