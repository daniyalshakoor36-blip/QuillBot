import { useEffect, useState } from "react";
import { AdminPanel, PublicSiteConfig } from "./components/AdminPanel";
import { AuthPage } from "./components/AuthPage";
import { CitationTool } from "./components/CitationTool";
import { DetectorTool } from "./components/DetectorTool";
import { GrammarTool } from "./components/GrammarTool";
import { AuthMode, Header } from "./components/Header";
import { HistoryDrawer } from "./components/HistoryDrawer";
import { HumanizerTool } from "./components/HumanizerTool";
import { LandingSections } from "./components/LandingSections";
import { ParaphraserTool } from "./components/ParaphraserTool";
import { Sidebar, TOOL_ITEMS } from "./components/Sidebar";
import { SummarizerTool } from "./components/SummarizerTool";
import { TranslatorTool } from "./components/TranslatorTool";
import { AuthUser, HistoryItem, ToolId } from "./types/quill";

const HISTORY_STORAGE_KEY = "quillbot_history_v1";
const THEME_STORAGE_KEY = "quillbot_theme_v1";

const TOOL_HEADERS: Record<ToolId, { title: string; subtitle: string }> = {
  paraphraser: {
    title: "Paraphraser",
    subtitle: "Rewrite text in your exact tone with interactive synonyms and freeze words.",
  },
  grammar: {
    title: "Grammar Checker",
    subtitle: "Scan spelling, grammar, punctuation, and clarity with instant one-click fixes.",
  },
  detector: {
    title: "AI Detector",
    subtitle: "Evaluate writing patterns sentence-by-sentence for AI vs. human phrasing.",
  },
  humanizer: {
    title: "AI Humanizer",
    subtitle: "Transform stiff, robotic sentences into natural, fluid human writing.",
  },
  summarizer: {
    title: "Summarizer",
    subtitle: "Condense articles, essays, and reports into crisp key sentences or paragraphs.",
  },
  translator: {
    title: "Translator",
    subtitle: "Translate accurately across 16+ languages while preserving tone and layout.",
  },
  citation: {
    title: "Citation Generator",
    subtitle: "Generate formatted APA, MLA, Chicago, Harvard, and IEEE citations in seconds.",
  },
};

export default function App() {
  const [activeTool, setActiveTool] = useState<ToolId>("paraphraser");
  const [isAdminView, setIsAdminView] = useState(false);
  const [authView, setAuthView] = useState<AuthMode | null>(null);

  // Session tokens kept strictly in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authGateReason, setAuthGateReason] = useState<string | null>(null);

  const [siteConfig, setSiteConfig] = useState<PublicSiteConfig>({
    disabledTools: [],
    maxWords: 2000,
    announcement: "",
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === "dark";
    } catch {
      return false;
    }
  });
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as HistoryItem[]) : [];
    } catch {
      return [];
    }
  });
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Cross-tool handoffs (Detector -> Humanizer, History -> Paraphraser)
  const [humanizerPrefill, setHumanizerPrefill] = useState<string | undefined>(undefined);
  const [restoredPair, setRestoredPair] = useState<{
    input?: string;
    output?: string;
  }>({});

  useEffect(() => {
    fetch("/api/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.disabledTools)) {
          setSiteConfig({
            disabledTools: data.disabledTools,
            maxWords: Number(data.maxWords) || 2000,
            announcement: typeof data.announcement === "string" ? data.announcement : "",
          });
        }
      })
      .catch(() => {
        // Use defaults
      });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage error
    }
  }, [history]);

  const handleSelectTool = (tool: ToolId) => {
    setIsAdminView(false);
    setAuthView(null);
    setActiveTool(tool);
  };

  const handleOpenAdmin = () => {
    setAuthView(null);
    setIsAdminView(true);
  };

  const handleOpenAuth = (mode: AuthMode) => {
    setIsAdminView(false);
    setAuthGateReason(null);
    setAuthView(mode);
  };

  const handleRequireAuth = (actionLabel = "use this tool") => {
    setAuthGateReason(`Please sign up, register, or sign in to ${actionLabel}.`);
  };

  const handleAuthSuccess = (token: string, user: AuthUser) => {
    setUserToken(token);
    setCurrentUser(user);
    setAuthView(null);
    setAuthGateReason(null);
  };

  const handleSignOut = () => {
    setUserToken(null);
    setCurrentUser(null);
  };

  const handleSaveHistory = (entry: Omit<HistoryItem, "id" | "createdAt">) => {
    const next: HistoryItem = {
      ...entry,
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    };
    setHistory((prev) => [next, ...prev].slice(0, 40));
  };

  const handleRestoreHistory = (item: HistoryItem) => {
    setIsAdminView(false);
    setAuthView(null);
    setActiveTool(item.tool);
    if (item.tool === "paraphraser") {
      setRestoredPair({ input: item.inputText, output: item.outputText });
    }
  };

  const handleSendToHumanizer = (text: string) => {
    setHumanizerPrefill(text);
    setIsAdminView(false);
    setAuthView(null);
    setActiveTool("humanizer");
  };

  const currentHeader = TOOL_HEADERS[activeTool];
  const currentToolMeta = TOOL_ITEMS.find((t) => t.id === activeTool);
  const isToolPaused = siteConfig.disabledTools.includes(activeTool);

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTool={activeTool}
        onSelectTool={handleSelectTool}
        historyCount={history.length}
        onOpenHistory={() => setIsHistoryOpen(true)}
        currentUser={currentUser}
        authView={authView}
        onOpenAuth={handleOpenAuth}
      />

      {siteConfig.announcement && (
        <div className="bg-[#ECFDF3] dark:bg-[#15281D] border-b border-[#499557]/25 px-4 py-2 text-center text-xs font-medium text-[#1F6A30] dark:text-[#86EFAC]">
          {siteConfig.announcement}
        </div>
      )}

      <main id="workbench-root" className="flex-1 pt-6 pb-8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 flex flex-col lg:flex-row gap-5">
          <Sidebar
            activeTool={activeTool}
            onSelectTool={handleSelectTool}
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
            isAdminOpen={isAdminView}
            onOpenAdmin={handleOpenAdmin}
            authView={authView}
            onOpenAuth={handleOpenAuth}
            currentUser={currentUser}
            disabledTools={siteConfig.disabledTools}
          />

          <div className="flex-1 min-w-0">
            {isAdminView ? (
              <AdminPanel
                token={adminToken}
                onSetToken={setAdminToken}
                onExitAdmin={() => setIsAdminView(false)}
                onConfigUpdated={setSiteConfig}
              />
            ) : authView !== null ? (
              <AuthPage
                initialMode={authView}
                currentUser={currentUser}
                onAuthSuccess={handleAuthSuccess}
                onSignOut={handleSignOut}
                onBackToWorkbench={() => setAuthView(null)}
              />
            ) : (
              <>
                {/* Active Tool Heading Row */}
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-3">
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1E242B] dark:text-white">
                      {currentHeader.title}
                    </h1>
                    <span className="hidden sm:inline text-xs text-[#64748B] dark:text-[#94A3B8]">
                      {currentHeader.subtitle}
                    </span>
                  </div>
                  {currentToolMeta && (
                    <span className="text-xs font-medium text-[#499557] dark:text-[#6EE787]">
                      {isToolPaused ? "Paused by admin" : `Max ${siteConfig.maxWords} words`}
                    </span>
                  )}
                </div>

                {isToolPaused ? (
                  <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-10 text-center space-y-3">
                    <h2 className="text-base font-bold text-[#1E242B] dark:text-white">
                      {currentHeader.title} is temporarily paused
                    </h2>
                    <p className="text-xs text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
                      The administrator has temporarily disabled this tool. Choose another active tool from the sidebar or re-enable it in the Admin Panel.
                    </p>
                  </div>
                ) : (
                  <>
                    {activeTool === "paraphraser" && (
                      <ParaphraserTool
                        onSaveHistory={handleSaveHistory}
                        restoredInput={restoredPair.input}
                        restoredOutput={restoredPair.output}
                        userToken={userToken}
                        onRequireAuth={() => handleRequireAuth("paraphrase text")}
                      />
                    )}
                    {activeTool === "grammar" && (
                      <GrammarTool
                        onSaveHistory={handleSaveHistory}
                        userToken={userToken}
                        onRequireAuth={() => handleRequireAuth("check grammar")}
                      />
                    )}
                    {activeTool === "detector" && (
                      <DetectorTool
                        onSaveHistory={handleSaveHistory}
                        onSendToHumanizer={handleSendToHumanizer}
                        userToken={userToken}
                        onRequireAuth={() => handleRequireAuth("scan for AI content")}
                      />
                    )}
                    {activeTool === "humanizer" && (
                      <HumanizerTool
                        onSaveHistory={handleSaveHistory}
                        prefillText={humanizerPrefill}
                        userToken={userToken}
                        onRequireAuth={() => handleRequireAuth("humanize text")}
                      />
                    )}
                    {activeTool === "summarizer" && (
                      <SummarizerTool
                        onSaveHistory={handleSaveHistory}
                        userToken={userToken}
                        onRequireAuth={() => handleRequireAuth("summarize text")}
                      />
                    )}
                    {activeTool === "translator" && (
                      <TranslatorTool
                        onSaveHistory={handleSaveHistory}
                        userToken={userToken}
                        onRequireAuth={() => handleRequireAuth("translate text")}
                      />
                    )}
                    {activeTool === "citation" && (
                      <CitationTool
                        userToken={userToken}
                        onRequireAuth={() => handleRequireAuth("generate citations")}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>

        <LandingSections
          onSelectTool={handleSelectTool}
          onOpenAdmin={handleOpenAdmin}
          onOpenAuth={handleOpenAuth}
        />
      </main>

      {authGateReason && !userToken && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sign up or sign in required"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <AuthPage
            initialMode="signup"
            currentUser={currentUser}
            onAuthSuccess={handleAuthSuccess}
            onSignOut={handleSignOut}
            onBackToWorkbench={() => setAuthGateReason(null)}
            gateMessage={authGateReason}
            isModal
          />
        </div>
      )}

      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        items={history}
        onClearAll={() => setHistory([])}
        onDeleteItem={(id) =>
          setHistory((prev) => prev.filter((item) => item.id !== id))
        }
        onRestoreItem={handleRestoreHistory}
      />
    </div>
  );
}
