import { useEffect, useState } from "react";
import { BookMarked, Check, Copy, Download, Loader2, Plus, Trash2, Wand2 } from "lucide-react";
import { CitationStyle, SavedCitation, SourceType } from "../types/quill";
import { copyToClipboard, downloadTextFile } from "../utils/textDiff";

const STYLES: CitationStyle[] = ["APA 7th", "MLA 9th", "Chicago 17th", "Harvard", "IEEE"];
const SOURCE_TYPES: SourceType[] = ["Website", "Journal Article", "Book", "Video"];

const CITATIONS_STORAGE_KEY = "quillbot_saved_citations_v1";

export function CitationTool() {
  const [style, setStyle] = useState<CitationStyle>("APA 7th");
  const [generatedStyle, setGeneratedStyle] = useState<CitationStyle>("APA 7th");
  const [sourceType, setSourceType] = useState<SourceType>("Website");
  const [quickQuery, setQuickQuery] = useState("");
  const [fields, setFields] = useState({
    title: "",
    authors: "",
    year: "",
    publisher: "",
    url: "",
  });

  const [fullCitation, setFullCitation] = useState("");
  const [inTextCitation, setInTextCitation] = useState("");
  const [savedList, setSavedList] = useState<SavedCitation[]>(() => {
    try {
      const raw = localStorage.getItem(CITATIONS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedCitation[]) : [];
    } catch {
      return [];
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CITATIONS_STORAGE_KEY, JSON.stringify(savedList));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedList]);

  const handleGenerate = async (useQuery: boolean, overrideStyle?: CitationStyle) => {
    const targetStyle = overrideStyle ?? style;
    if (useQuery && !quickQuery.trim()) {
      setErrorMsg("Enter a URL, DOI, book title, or article title.");
      return;
    }
    if (!useQuery && !fields.title.trim()) {
      setErrorMsg("Enter at least a source title to format the citation.");
      return;
    }

    setErrorMsg("");
    setIsLoading(true);
    try {
      const res = await fetch("/api/citation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: useQuery ? quickQuery.trim() : undefined,
          style: targetStyle,
          sourceType,
          fields: useQuery ? undefined : fields,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Citation formatting failed.");

      setFullCitation(data.fullCitation || "");
      setInTextCitation(data.inTextCitation || "");
      setGeneratedStyle(targetStyle);
      if (data.extractedFields) {
        if (useQuery) {
          setFields({
            title: data.extractedFields.title || "",
            authors: data.extractedFields.authors || "",
            year: data.extractedFields.year || "",
            publisher: data.extractedFields.publisher || "",
            url: data.extractedFields.url || "",
          });
        } else {
          setFields({
            title: data.extractedFields.title || fields.title,
            authors: data.extractedFields.authors || fields.authors,
            year: data.extractedFields.year || fields.year,
            publisher: data.extractedFields.publisher || fields.publisher,
            url: data.extractedFields.url || fields.url,
          });
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Citation error.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveToBibliography = () => {
    if (!fullCitation) return;
    const entry: SavedCitation = {
      id: `cit-${Date.now()}`,
      style: generatedStyle,
      sourceType,
      fullCitation,
      inTextCitation,
      createdAt: Date.now(),
    };
    setSavedList((prev) => [entry, ...prev]);
  };

  const handleCopyText = async (key: string, value: string) => {
    if (await copyToClipboard(value)) {
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1600);
    }
  };

  return (
    <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden shadow-xs">
      {/* Top Style & Source Bar */}
      <div className="px-4 py-2.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex flex-wrap items-center justify-between gap-3 bg-[#FAFBFD] dark:bg-[#161D25]">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8] mr-1">
            Style:
          </span>
          {STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setStyle(s);
                if (fullCitation && fields.title.trim()) {
                  handleGenerate(false, s);
                }
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                style === s
                  ? "bg-[#ECFDF3] dark:bg-[#192F22] text-[#499557] dark:text-[#6EE787]"
                  : "text-[#4A5568] dark:text-[#A0AEC0] hover:bg-[#F1F5F9] dark:hover:bg-[#1E2732]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {SOURCE_TYPES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setSourceType(st)}
              className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                sourceType === st
                  ? "bg-[#1E242B] dark:bg-white text-white dark:text-[#1E242B]"
                  : "text-[#64748B] hover:text-[#1E242B] dark:hover:text-white"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E9EC] dark:divide-[#242D37]">
        {/* Left: Auto-cite & Manual Fields (6 cols) */}
        <div className="lg:col-span-6 p-5 space-y-5">
          <div>
            <label
              htmlFor="citation-quick-input"
              className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1.5"
            >
              Smart Auto-Cite (URL, DOI, Book, or Article Title)
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGenerate(true);
              }}
              className="flex gap-2"
            >
              <input
                id="citation-quick-input"
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="e.g. https://arxiv.org/abs/1706.03762 or Attention Is All You Need"
                className="flex-1 text-sm px-3 py-2 rounded-lg bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#499557]"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white whitespace-nowrap cursor-pointer"
              >
                {isLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                <span>Auto-Cite</span>
              </button>
            </form>
          </div>

          <div className="pt-4 border-t border-[#E5E9EC] dark:border-[#242D37] space-y-3">
            <div className="text-xs font-semibold text-[#64748B] dark:text-[#94A3B8]">
              Or enter / edit source details manually:
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={fields.title}
                  onChange={(e) => setFields({ ...fields, title: e.target.value })}
                  placeholder="Title *"
                  className="w-full text-xs px-3 py-2 rounded-lg bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#499557]"
                />
              </div>
              <input
                type="text"
                value={fields.authors}
                onChange={(e) => setFields({ ...fields, authors: e.target.value })}
                placeholder="Author(s) (e.g. Vaswani, A., et al.)"
                className="w-full text-xs px-3 py-2 rounded-lg bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#499557]"
              />
              <input
                type="text"
                value={fields.year}
                onChange={(e) => setFields({ ...fields, year: e.target.value })}
                placeholder="Publication Year (e.g. 2024)"
                className="w-full text-xs px-3 py-2 rounded-lg bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#499557]"
              />
              <input
                type="text"
                value={fields.publisher}
                onChange={(e) => setFields({ ...fields, publisher: e.target.value })}
                placeholder="Website / Journal / Publisher"
                className="w-full text-xs px-3 py-2 rounded-lg bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#499557]"
              />
              <input
                type="text"
                value={fields.url}
                onChange={(e) => setFields({ ...fields, url: e.target.value })}
                placeholder="URL or DOI"
                className="w-full text-xs px-3 py-2 rounded-lg bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#499557]"
              />
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleGenerate(false)}
                disabled={isLoading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-[#499557] text-[#499557] dark:text-[#6EE787] hover:bg-[#ECFDF3] dark:hover:bg-[#192F22] cursor-pointer"
              >
                <BookMarked className="w-3.5 h-3.5" />
                <span>Format {style} Citation</span>
              </button>
              {(quickQuery || fields.title || fullCitation) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickQuery("");
                    setFields({ title: "", authors: "", year: "", publisher: "", url: "" });
                    setFullCitation("");
                    setInTextCitation("");
                    setErrorMsg("");
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Formatted Output + Saved Bibliography (6 cols) */}
        <div className="lg:col-span-6 p-5 bg-[#FCFDFD] dark:bg-[#10151B] flex flex-col justify-between gap-5">
          <div>
            <div className="text-xs font-semibold text-[#1E242B] dark:text-white mb-2">
              Formatted Citation ({fullCitation ? generatedStyle : style})
            </div>

            {fullCitation ? (
              <div className="p-4 rounded-xl bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] space-y-3">
                <div>
                  <div className="text-[11px] font-medium text-[#64748B] mb-1">
                    Bibliography Entry
                  </div>
                  <p className="text-sm leading-relaxed text-[#1E242B] dark:text-[#EDF2F7] select-all">
                    {fullCitation}
                  </p>
                </div>

                {inTextCitation && (
                  <div className="pt-2.5 border-t border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between gap-2">
                    <div className="text-xs text-[#4A5568] dark:text-[#A0AEC0]">
                      In-text: <span className="font-semibold text-[#1E242B] dark:text-white">{inTextCitation}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText("intext", inTextCitation)}
                      className="text-xs font-semibold text-[#499557] hover:underline cursor-pointer"
                    >
                      {copiedId === "intext" ? "Copied" : "Copy In-Text"}
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopyText("full", fullCitation)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#499557] text-white hover:bg-[#3B8249] cursor-pointer"
                  >
                    {copiedId === "full" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === "full" ? "Copied" : "Copy Citation"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveToBibliography}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1C252F] text-[#1E242B] dark:text-white hover:border-[#499557] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save to List</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#2C3744] text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
                Paste a URL, DOI, or title on the left to generate an instant {style} citation.
              </div>
            )}
          </div>

          {/* Saved Bibliography List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#1E242B] dark:text-white">
                Saved Bibliography ({savedList.length})
              </span>
              {savedList.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      "bibliography.txt",
                      savedList.map((c) => c.fullCitation).join("\n\n")
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#499557] hover:underline cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export All</span>
                </button>
              )}
            </div>

            {savedList.length === 0 ? (
              <p className="text-xs text-[#94A3B8] dark:text-[#64748B]">
                Citations you save will stay here for your paper.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto quill-scroll">
                {savedList.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] flex items-start justify-between gap-3"
                  >
                    <div className="text-xs leading-relaxed text-[#1E242B] dark:text-[#EDF2F7]">
                      <span className="text-[#64748B] dark:text-[#94A3B8] mr-1.5">
                        [{item.style}]
                      </span>
                      {item.fullCitation}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyText(item.id, item.fullCitation)}
                        className="p-1 text-[#64748B] hover:text-[#499557] cursor-pointer"
                        title="Copy"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-[#499557]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSavedList((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="p-1 text-[#64748B] hover:text-[#DC2626] cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
