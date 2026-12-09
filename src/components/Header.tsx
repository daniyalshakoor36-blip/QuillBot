import { History } from "lucide-react";
import { ToolId } from "../types/quill";
import { QuillLogo } from "./QuillLogo";

interface HeaderProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  historyCount: number;
  onOpenHistory: () => void;
}

export function Header({
  activeTool,
  onSelectTool,
  historyCount,
  onOpenHistory,
}: HeaderProps) {
  const navItems: Array<{ id: ToolId; label: string }> = [
    { id: "paraphraser", label: "Paraphraser" },
    { id: "grammar", label: "Grammar" },
    { id: "detector", label: "AI Detector" },
    { id: "summarizer", label: "Summarizer" },
    { id: "citation", label: "Citations" },
  ];

  const handleNavClick = (tool: ToolId) => {
    onSelectTool(tool);
    document.getElementById("workbench-root")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-[#131920]/95 backdrop-blur-md border-b border-[#E5E9EC] dark:border-[#242D37]">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#workbench-root"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick("paraphraser");
          }}
          className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-[#1E242B] dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#499557] rounded-md"
        >
          <QuillLogo className="w-8 h-8 shrink-0" />
          <span className="font-display">QuillBot</span>
        </a>

        {/* Zone 2: 5 concise single-line text nav links */}
        <nav
          aria-label="Primary writing tools"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeTool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#499557] rounded ${
                  isActive
                    ? "text-[#499557] dark:text-[#6EE787] font-semibold"
                    : "text-[#4A5568] dark:text-[#A0AEC0] hover:text-[#1E242B] dark:hover:text-white"
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[#499557] dark:bg-[#6EE787]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#499557]"
          >
            <History className="w-4 h-4 shrink-0" />
            <span>
              History{historyCount > 0 ? ` (${historyCount})` : ""}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
