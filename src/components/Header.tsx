import { History, UserCircle2 } from "lucide-react";
import { AuthUser, ToolId } from "../types/quill";
import { QuillLogo } from "./QuillLogo";

export type AuthMode = "signin" | "signup" | "register";

interface HeaderProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  historyCount: number;
  onOpenHistory: () => void;
  currentUser: AuthUser | null;
  authView: AuthMode | null;
  onOpenAuth: (mode: AuthMode) => void;
}

export function Header({
  activeTool,
  onSelectTool,
  historyCount,
  onOpenHistory,
  currentUser,
  authView,
  onOpenAuth,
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

  const handleAuthClick = (mode: AuthMode) => {
    onOpenAuth(mode);
    document.getElementById("workbench-root")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <header className="sticky top-0 z-40 h-16 bg-white/95 dark:bg-[#131920]/95 backdrop-blur-md border-b border-[#E5E9EC] dark:border-[#242D37]">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-6">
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
          className="hidden lg:flex items-center gap-6 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = authView === null && activeTool === item.id;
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

        {/* Zone 3: History + Sign In / Sign Up / Register */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-[#D8DFE5] dark:border-[#2C3744] text-[#4A5568] dark:text-[#CBD5E1] hover:bg-[#F3F6F8] dark:hover:bg-[#1B232C] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#499557]"
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">History</span>
            {historyCount > 0 && (
              <span className="font-mono tabular-nums text-xs">({historyCount})</span>
            )}
          </button>

          {currentUser ? (
            <button
              type="button"
              onClick={() => handleAuthClick("signin")}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#ECFDF3] dark:bg-[#192F22] text-[#2E6F3A] dark:text-[#6EE787] border border-[#499557]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentUser.picture ? (
                <img
                  src={currentUser.picture}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <UserCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span className="max-w-[120px] truncate">{currentUser.name}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleAuthClick("signin")}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  authView === "signin"
                    ? "text-[#499557] dark:text-[#6EE787] bg-[#ECFDF3] dark:bg-[#192F22]"
                    : "text-[#1E242B] dark:text-white hover:bg-[#F3F6F8] dark:hover:bg-[#1B232C]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => handleAuthClick("signup")}
                className={`hidden sm:inline-flex px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  authView === "signup"
                    ? "border-[#499557] text-[#499557] dark:text-[#6EE787] bg-[#ECFDF3] dark:bg-[#192F22]"
                    : "border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white hover:bg-[#F3F6F8] dark:hover:bg-[#1B232C]"
                }`}
              >
                Sign Up
              </button>
              <button
                type="button"
                onClick={() => handleAuthClick("register")}
                className="inline-flex items-center px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#499557]"
              >
                Register
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
