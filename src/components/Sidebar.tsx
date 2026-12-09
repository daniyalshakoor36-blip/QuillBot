import {
  BookMarked,
  CheckCheck,
  FileText,
  Languages,
  Moon,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { ToolId } from "../types/quill";

interface SidebarProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isAdminOpen: boolean;
  onOpenAdmin: () => void;
  disabledTools?: ToolId[];
}

export const TOOL_ITEMS: Array<{
  id: ToolId;
  label: string;
  shortLabel: string;
  accentBg: string;
  accentText: string;
  icon: typeof RefreshCw;
}> = [
  {
    id: "paraphraser",
    label: "Paraphraser",
    shortLabel: "Paraphrase",
    accentBg: "bg-[#499557]",
    accentText: "text-[#499557]",
    icon: RefreshCw,
  },
  {
    id: "grammar",
    label: "Grammar Checker",
    shortLabel: "Grammar",
    accentBg: "bg-[#DC2626]",
    accentText: "text-[#DC2626]",
    icon: CheckCheck,
  },
  {
    id: "detector",
    label: "AI Detector",
    shortLabel: "AI Detector",
    accentBg: "bg-[#D97706]",
    accentText: "text-[#D97706]",
    icon: ScanSearch,
  },
  {
    id: "humanizer",
    label: "AI Humanizer",
    shortLabel: "Humanizer",
    accentBg: "bg-[#0D9488]",
    accentText: "text-[#0D9488]",
    icon: Sparkles,
  },
  {
    id: "summarizer",
    label: "Summarizer",
    shortLabel: "Summarizer",
    accentBg: "bg-[#7C3AED]",
    accentText: "text-[#7C3AED]",
    icon: FileText,
  },
  {
    id: "translator",
    label: "Translator",
    shortLabel: "Translate",
    accentBg: "bg-[#2563EB]",
    accentText: "text-[#2563EB]",
    icon: Languages,
  },
  {
    id: "citation",
    label: "Citation Generator",
    shortLabel: "Citations",
    accentBg: "bg-[#0284C7]",
    accentText: "text-[#0284C7]",
    icon: BookMarked,
  },
];

export function Sidebar({
  activeTool,
  onSelectTool,
  isDark,
  onToggleTheme,
  isAdminOpen,
  onOpenAdmin,
  disabledTools = [],
}: SidebarProps) {
  return (
    <>
      {/* Desktop Left Tool Rail (QuillBot signature vertical rail) */}
      <aside
        aria-label="Writing tool switcher"
        className="hidden lg:flex flex-col justify-between w-[204px] shrink-0 bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-2.5 self-start sticky top-20"
      >
        <div className="flex flex-col gap-1">
          {TOOL_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !isAdminOpen && activeTool === item.id;
            const isPaused = disabledTools.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTool(item.id)}
                className={`group flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#499557] ${
                  isActive
                    ? "bg-[#ECFDF3] dark:bg-[#192F22] text-[#1E242B] dark:text-white font-semibold"
                    : "text-[#4A5568] dark:text-[#A0AEC0] hover:bg-[#F3F6F8] dark:hover:bg-[#1B232C] hover:text-[#1E242B] dark:hover:text-white font-medium"
                } ${isPaused ? "opacity-60" : ""}`}
              >
                <span
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                    isActive
                      ? `${item.accentBg} text-white`
                      : "bg-[#F1F5F9] dark:bg-[#1E2732] text-[#475569] dark:text-[#CBD5E1]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="truncate flex-1">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t border-[#E5E9EC] dark:border-[#242D37] space-y-1">
          <button
            type="button"
            onClick={onOpenAdmin}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isAdminOpen
                ? "bg-[#ECFDF3] dark:bg-[#192F22] text-[#499557] dark:text-[#6EE787]"
                : "text-[#4A5568] dark:text-[#A0AEC0] hover:bg-[#F3F6F8] dark:hover:bg-[#1B232C] hover:text-[#1E242B] dark:hover:text-white"
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Admin Panel</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#4A5568] dark:text-[#A0AEC0] hover:bg-[#F3F6F8] dark:hover:bg-[#1B232C] hover:text-[#1E242B] dark:hover:text-white transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              {isDark ? (
                <Sun className="w-4 h-4 text-[#F59E0B]" />
              ) : (
                <Moon className="w-4 h-4 text-[#475569]" />
              )}
              <span>{isDark ? "Light Theme" : "Dark Theme"}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Compact Tool Strip */}
      <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar">
        {TOOL_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = !isAdminOpen && activeTool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTool(item.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                isActive
                  ? "bg-[#499557] text-white border-[#499557]"
                  : "bg-white dark:bg-[#131920] text-[#4A5568] dark:text-[#A0AEC0] border-[#E5E9EC] dark:border-[#242D37]"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenAdmin}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
            isAdminOpen
              ? "bg-[#499557] text-white border-[#499557]"
              : "bg-white dark:bg-[#131920] text-[#4A5568] dark:text-[#A0AEC0] border-[#E5E9EC] dark:border-[#242D37]"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Admin</span>
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border bg-white dark:bg-[#131920] text-[#4A5568] dark:text-[#A0AEC0] border-[#E5E9EC] dark:border-[#242D37] cursor-pointer"
        >
          {isDark ? <Sun className="w-3.5 h-3.5 text-[#F59E0B]" /> : <Moon className="w-3.5 h-3.5" />}
          <span>{isDark ? "Light" : "Dark"}</span>
        </button>
      </div>
    </>
  );
}
