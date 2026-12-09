import { useMemo, useState } from "react";
import { Check, Copy, Search, Trash2, X } from "lucide-react";
import { HistoryItem, ToolId } from "../types/quill";
import { copyToClipboard } from "../utils/textDiff";

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: HistoryItem[];
  onClearAll: () => void;
  onDeleteItem: (id: string) => void;
  onRestoreItem: (item: HistoryItem) => void;
}

const TOOL_LABELS: Record<ToolId, string> = {
  paraphraser: "Paraphraser",
  grammar: "Grammar Checker",
  detector: "AI Detector",
  humanizer: "AI Humanizer",
  summarizer: "Summarizer",
  translator: "Translator",
  citation: "Citations",
};

export function HistoryDrawer({
  isOpen,
  onClose,
  items,
  onClearAll,
  onDeleteItem,
  onRestoreItem,
}: HistoryDrawerProps) {
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.inputPreview.toLowerCase().includes(q) ||
        item.outputPreview.toLowerCase().includes(q)
    );
  }, [items, query]);

  if (!isOpen) return null;

  const handleCopy = async (id: string, text: string) => {
    if (await copyToClipboard(text)) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Saved writing history"
    >
      <div
        className="w-full max-w-md h-full bg-white dark:bg-[#131920] border-l border-[#E5E9EC] dark:border-[#242D37] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#1E242B] dark:text-white">
              Recent History
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Saved locally in your browser
            </p>
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-medium text-[#DC2626] hover:underline px-2 py-1 cursor-pointer"
              >
                Clear All
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close history"
              className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2732] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-3 border-b border-[#E5E9EC] dark:border-[#242D37]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search past rewrites, summaries, translations..."
              className="w-full pl-9 pr-3 py-2 rounded-lg text-xs bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#499557]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 quill-scroll">
          {filtered.length === 0 ? (
            <div className="text-center py-16 px-6">
              <p className="text-sm font-medium text-[#64748B] dark:text-[#94A3B8]">
                {items.length === 0
                  ? "No saved history yet."
                  : "No matching history entries."}
              </p>
              <p className="text-xs text-[#94A3B8] dark:text-[#64748B] mt-1">
                Paraphrases, grammar scans, summaries, and translations automatically appear here.
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border border-[#E5E9EC] dark:border-[#242D37] bg-[#FAFBFD] dark:bg-[#161D25] space-y-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                  <span className="font-semibold text-[#1E242B] dark:text-white">
                    {TOOL_LABELS[item.tool]} · {item.title}
                  </span>
                  <span>
                    {new Date(item.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>

                <p className="text-xs text-[#4A5568] dark:text-[#CBD5E1] line-clamp-2 leading-relaxed">
                  {item.outputPreview || item.inputPreview}
                </p>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-mono text-[#64748B]">
                    {item.meta}
                  </span>
                  <div className="flex items-center gap-2">
                    {(item.tool === "paraphraser" ||
                      item.tool === "grammar" ||
                      item.tool === "humanizer" ||
                      item.tool === "summarizer" ||
                      item.tool === "translator") && (
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreItem(item);
                          onClose();
                        }}
                        className="text-xs font-semibold text-[#499557] hover:underline cursor-pointer"
                      >
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(item.id, item.outputText || item.inputText)
                      }
                      className="p-1 text-[#64748B] hover:text-[#499557] cursor-pointer"
                      title="Copy output"
                    >
                      {copiedId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-[#499557]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      className="p-1 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                      title="Delete entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
