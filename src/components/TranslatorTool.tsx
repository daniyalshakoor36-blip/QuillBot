import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Languages,
  Loader2,
  Trash2,
} from "lucide-react";
import { HistoryItem } from "../types/quill";
import { copyToClipboard, countWords, downloadTextFile } from "../utils/textDiff";

interface TranslatorToolProps {
  onSaveHistory: (item: Omit<HistoryItem, "id" | "createdAt">) => void;
  restoredInput?: string;
  restoredOutput?: string;
  restoredNonce?: number;
}

const LANGUAGES = [
  "English",
  "Urdu",
  "Hindi",
  "Arabic",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Italian",
  "Turkish",
  "Chinese (Simplified)",
  "Japanese",
  "Korean",
  "Russian",
  "Dutch",
  "Indonesian",
];

const SAMPLE_TRANSLATE_TEXT =
  "Clear communication helps teams collaborate across borders and share ideas effortlessly.";

function matchSupportedLanguage(langName: string): string | null {
  const lower = langName.trim().toLowerCase();
  if (!lower) return null;
  const exact = LANGUAGES.find((l) => l.toLowerCase() === lower);
  if (exact) return exact;
  const prefix = LANGUAGES.find(
    (l) => lower.startsWith(l.toLowerCase()) || l.toLowerCase().startsWith(lower)
  );
  return prefix ?? null;
}

export function TranslatorTool({
  onSaveHistory,
  restoredInput,
  restoredOutput,
  restoredNonce,
}: TranslatorToolProps) {
  const [inputText, setInputText] = useState("");
  const [outputText, setOutputText] = useState("");
  const [sourceLang, setSourceLang] = useState("Auto-detect");
  const [detectedLang, setDetectedLang] = useState("");
  const [targetLang, setTargetLang] = useState("Urdu");
  const [tone, setTone] = useState("Standard");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (restoredNonce) {
      if (restoredInput !== undefined) setInputText(restoredInput);
      if (restoredOutput !== undefined) setOutputText(restoredOutput);
      setErrorMsg("");
    }
  }, [restoredInput, restoredOutput, restoredNonce]);

  const inputWords = useMemo(() => countWords(inputText), [inputText]);

  const handleSwap = () => {
    if (sourceLang === "Auto-detect") {
      const matched = detectedLang ? matchSupportedLanguage(detectedLang) : null;
      if (matched) {
        setSourceLang(targetLang);
        setTargetLang(matched);
      } else {
        setSourceLang(targetLang);
        setTargetLang(targetLang === "English" ? "Urdu" : "English");
      }
    } else {
      const prevSrc = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSrc);
    }
    if (outputText) {
      setInputText(outputText);
      setOutputText(inputText);
      setDetectedLang("");
    }
  };

  const handleTranslate = async () => {
    if (!inputText.trim()) {
      setErrorMsg("Enter text to translate.");
      return;
    }
    setErrorMsg("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText, sourceLang, targetLang, tone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Translation failed.");

      setOutputText(data.translatedText || "");
      setDetectedLang(data.detectedSourceLang || "");

      onSaveHistory({
        tool: "translator",
        title: `${data.detectedSourceLang || sourceLang} → ${targetLang}`,
        inputPreview: inputText.trim().slice(0, 90),
        outputPreview: (data.translatedText || "").trim().slice(0, 90),
        inputText,
        outputText: data.translatedText || "",
        meta: `${targetLang} · ${tone}`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Translation failed.");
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
    if (!outputText) return;
    if (await copyToClipboard(outputText)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden shadow-xs">
      <div className="px-4 py-2.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#161D25]">
        <div className="flex items-center gap-2">
          <select
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            aria-label="Source language"
            className="text-xs font-semibold text-[#1E242B] dark:text-[#EDF2F7] bg-white dark:bg-[#1C252F] border border-[#D8DFE5] dark:border-[#2C3744] rounded-md px-2.5 py-1.5 cursor-pointer"
          >
            <option value="Auto-detect">Auto-detect</option>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSwap}
            title="Swap languages"
            aria-label="Swap languages"
            className="p-1.5 rounded-md border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#4A5568] dark:text-[#CBD5E1] hover:border-[#499557] cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            aria-label="Target language"
            className="text-xs font-semibold text-[#1E242B] dark:text-[#EDF2F7] bg-white dark:bg-[#1C252F] border border-[#D8DFE5] dark:border-[#2C3744] rounded-md px-2.5 py-1.5 cursor-pointer"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">Tone:</span>
          {["Standard", "Formal", "Casual"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTone(t)}
              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                tone === t
                  ? "bg-[#ECFDF3] dark:bg-[#192F22] text-[#499557] dark:text-[#6EE787]"
                  : "text-[#64748B] hover:text-[#1E242B] dark:hover:text-white"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9EC] dark:divide-[#242D37]">
        <div className="flex flex-col min-h-[380px]">
          <div className="relative flex-1 p-5">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !isLoading) {
                  e.preventDefault();
                  handleTranslate();
                }
              }}
              placeholder="Enter text in any language..."
              aria-label="Source text to translate"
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
                  onClick={() => setInputText(SAMPLE_TRANSLATE_TEXT)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-[#F8FAFB] dark:bg-[#171E27] text-[#4A5568] dark:text-[#CBD5E1] hover:border-[#499557] hover:text-[#499557] cursor-pointer"
                >
                  Try Sample Text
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
                    setOutputText("");
                    setDetectedLang("");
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
              onClick={handleTranslate}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white transition-colors cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Translating...</span>
                </>
              ) : (
                <>
                  <Languages className="w-4 h-4" />
                  <span>Translate</span>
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
            ) : outputText ? (
              <p
                dir="auto"
                className="text-[15.5px] leading-[1.8] text-[#1E242B] dark:text-[#EDF2F7] whitespace-pre-wrap"
              >
                {outputText}
              </p>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                <p className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
                  Translation output will appear here.
                </p>
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between bg-[#FAFBFD] dark:bg-[#161D25]">
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {detectedLang ? `Detected: ${detectedLang}` : `Target: ${targetLang}`}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => downloadTextFile("quillbot-translation.txt", outputText)}
                disabled={!outputText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#334155] dark:text-[#E2E8F0] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                disabled={!outputText}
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
