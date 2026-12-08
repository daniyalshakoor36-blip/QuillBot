import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { AuthUser, ToolId } from "../types/quill";
import { TOOL_ITEMS } from "./Sidebar";

export interface PublicSiteConfig {
  disabledTools: ToolId[];
  maxWords: number;
  announcement: string;
}

interface AdminOverview {
  passcodeSource: "env" | "claimed" | "unclaimed";
  settings: {
    disabledTools: ToolId[];
    maxWords: number;
    routingMode: "auto" | "fast";
    announcement: string;
  };
  summary: {
    totalRequests: number;
    totalErrors: number;
    totalWords: number;
    avgLatencyMs: number;
    totalUsers?: number;
  };
  users?: AuthUser[];
  toolMetrics: Record<
    ToolId,
    {
      requests: number;
      errors: number;
      wordsProcessed: number;
      totalLatencyMs: number;
    }
  >;
  logs: Array<{
    id: string;
    tool: ToolId;
    detail: string;
    words: number;
    model: string;
    latencyMs: number;
    status: "ok" | "error";
    timestamp: number;
  }>;
}

interface AdminPanelProps {
  token: string | null;
  onSetToken: (token: string | null) => void;
  onExitAdmin: () => void;
  onConfigUpdated: (config: PublicSiteConfig) => void;
}

export function AdminPanel({
  token,
  onSetToken,
  onExitAdmin,
  onConfigUpdated,
}: AdminPanelProps) {
  const [authStatus, setAuthStatus] = useState<{
    configured: boolean;
    source: "env" | "claimed" | "unclaimed";
  } | null>(null);
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [dashboardError, setDashboardError] = useState("");

  const [draftDisabled, setDraftDisabled] = useState<ToolId[]>([]);
  const [draftMaxWords, setDraftMaxWords] = useState<number>(2000);
  const [draftRouting, setDraftRouting] = useState<"auto" | "fast">("auto");
  const [draftAnnouncement, setDraftAnnouncement] = useState<string>("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/status");
      const data = await res.json();
      if (res.ok) setAuthStatus(data);
    } catch {
      setAuthError("Unable to reach server.");
    }
  }, []);

  const fetchOverview = useCallback(
    async (bearer: string) => {
      setLoadingOverview(true);
      setDashboardError("");
      try {
        const res = await fetch("/api/admin/overview", {
          headers: { Authorization: `Bearer ${bearer}` },
        });
        if (res.status === 401) {
          onSetToken(null);
          await fetchStatus();
          return;
        }
        const data = (await res.json()) as AdminOverview & { error?: string };
        if (!res.ok) throw new Error(data.error || "Failed to load admin overview.");
        setOverview(data);
        setDraftDisabled(data.settings.disabledTools);
        setDraftMaxWords(data.settings.maxWords);
        setDraftRouting(data.settings.routingMode);
        setDraftAnnouncement(data.settings.announcement);
      } catch (err) {
        setDashboardError(
          err instanceof Error ? err.message : "Failed to load admin dashboard."
        );
      } finally {
        setLoadingOverview(false);
      }
    },
    [fetchStatus, onSetToken]
  );

  useEffect(() => {
    if (!token) {
      fetchStatus();
    } else {
      fetchOverview(token);
    }
  }, [token, fetchStatus, fetchOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) {
      setAuthError("Please enter the admin passcode.");
      return;
    }
    setAuthError("");
    setAuthLoading(true);

    const endpoint =
      authStatus && !authStatus.configured ? "/api/admin/claim" : "/api/admin/login";

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Authentication failed.");
      }
      setPasscode("");
      onSetToken(data.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed.");
      await fetchStatus();
    } finally {
      setAuthLoading(false);
    }
  };

  const handleToggleTool = (toolId: ToolId) => {
    setDraftDisabled((prev) =>
      prev.includes(toolId) ? prev.filter((t) => t !== toolId) : [...prev, toolId]
    );
  };

  const handleSaveSettings = async () => {
    if (!token) return;
    setSavingSettings(true);
    setSavedNotice("");
    setDashboardError("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          disabledTools: draftDisabled,
          maxWords: draftMaxWords,
          routingMode: draftRouting,
          announcement: draftAnnouncement,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings.");
      onConfigUpdated({
        disabledTools: data.settings.disabledTools,
        maxWords: data.settings.maxWords,
        announcement: data.settings.announcement,
      });
      setSavedNotice("Settings saved");
      setTimeout(() => setSavedNotice(""), 2200);
      await fetchOverview(token);
    } catch (err) {
      setDashboardError(
        err instanceof Error ? err.message : "Could not update settings."
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetLogs = async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/admin/reset-logs", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        await fetchOverview(token);
      }
    } catch {
      // Ignore
    }
  };

  // Unauthenticated View (Login or First-Run Passcode Claim)
  if (!token) {
    const isClaimMode = authStatus && !authStatus.configured;
    return (
      <div className="max-w-md mx-auto my-8 bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[#ECFDF3] dark:bg-[#192F22] text-[#499557] dark:text-[#6EE787] flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#1E242B] dark:text-white">
                {isClaimMode ? "Initialize Admin Passcode" : "Admin Panel Login"}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {isClaimMode
                  ? "First-run setup: set your passcode to lock the console"
                  : "Enter your admin passcode to continue"}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-passcode-input"
              className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1.5"
            >
              Admin Passcode
            </label>
            <div className="relative">
              <input
                id="admin-passcode-input"
                type={showPasscode ? "text" : "password"}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                autoFocus
                placeholder={isClaimMode ? "Enter passcode (e.g. 4721)" : "Enter passcode"}
                className="w-full pr-10 pl-3.5 py-2.5 rounded-lg text-sm bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#499557]"
              />
              <button
                type="button"
                onClick={() => setShowPasscode((v) => !v)}
                aria-label={showPasscode ? "Hide passcode" : "Show passcode"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1E242B] dark:hover:text-white cursor-pointer"
              >
                {showPasscode ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-lg border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
              {authError}
            </div>
          )}

          {isClaimMode && (
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
              For permanent persistence across restarts, set{" "}
              <code className="font-mono text-[#1E242B] dark:text-white">ADMIN_PASSCODE</code>{" "}
              in <strong>Settings &gt; Secrets</strong>.
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={authLoading}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white transition-colors cursor-pointer"
            >
              {authLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              <span>{isClaimMode ? "Set Passcode & Open" : "Unlock Admin Panel"}</span>
            </button>

            <button
              type="button"
              onClick={onExitAdmin}
              className="py-2.5 px-3.5 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] text-[#4A5568] dark:text-[#CBD5E1] hover:border-[#499557] cursor-pointer"
            >
              Back
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Authenticated Admin Console
  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] text-[#4A5568] dark:text-[#CBD5E1] hover:border-[#499557] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Workbench</span>
          </button>
          <div>
            <h2 className="text-lg font-bold text-[#1E242B] dark:text-white">
              Admin Console
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Runtime telemetry, tool access controls, and word-limit configuration
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => fetchOverview(token)}
            disabled={loadingOverview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white hover:border-[#499557] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onSetToken(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1E242B] dark:bg-white text-white dark:text-[#1E242B] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Lock Panel</span>
          </button>
        </div>
      </div>

      {dashboardError && (
        <div className="p-3.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] text-xs text-[#991B1B]">
          {dashboardError}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-4">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Total Requests
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E242B] dark:text-white">
            {overview?.summary.totalRequests ?? 0}
          </div>
        </div>

        <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-4">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Words Processed
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E242B] dark:text-white">
            {(overview?.summary.totalWords ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-4">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Average Latency
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#499557] dark:text-[#6EE787]">
            {overview?.summary.avgLatencyMs ?? 0} ms
          </div>
        </div>

        <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-4">
          <div className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
            Registered Users / Errors
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E242B] dark:text-white">
            {overview?.summary.totalUsers ?? 0}
            <span className="text-sm font-normal text-[#64748B] dark:text-[#94A3B8]">
              {" "}
              / {overview?.summary.totalErrors ?? 0} err
            </span>
          </div>
        </div>
      </div>

      {/* Live Controls & Tool Metrics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Settings Panel (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[#E5E9EC] dark:border-[#242D37] pb-3">
            <h3 className="text-sm font-bold text-[#1E242B] dark:text-white">
              Workspace Controls
            </h3>
            {savedNotice && (
              <span className="text-xs font-semibold text-[#16A34A] dark:text-[#4ADE80]">
                {savedNotice}
              </span>
            )}
          </div>

          <div>
            <div className="text-xs font-semibold text-[#1E242B] dark:text-white mb-2">
              Active Tools
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TOOL_ITEMS.map((item) => {
                const isDisabled = draftDisabled.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleTool(item.id)}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      isDisabled
                        ? "border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-[#991B1B] dark:text-[#FCA5A5]"
                        : "border-[#E5E9EC] dark:border-[#242D37] bg-[#FAFBFD] dark:bg-[#161D25] text-[#1E242B] dark:text-white"
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="font-mono text-[11px] shrink-0 ml-2">
                      {isDisabled ? "Paused" : "Active"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="admin-max-words"
                className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1"
              >
                Max Words / Request
              </label>
              <input
                id="admin-max-words"
                type="number"
                min={50}
                max={10000}
                value={draftMaxWords}
                onChange={(e) => setDraftMaxWords(Number(e.target.value) || 2000)}
                className="w-full px-3 py-2 rounded-lg text-xs font-mono tabular-nums bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="admin-routing"
                className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1"
              >
                AI Model Routing
              </label>
              <select
                id="admin-routing"
                value={draftRouting}
                onChange={(e) =>
                  setDraftRouting(e.target.value === "fast" ? "fast" : "auto")
                }
                className="w-full px-2.5 py-2 rounded-lg text-xs font-semibold bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white"
              >
                <option value="auto">Auto (Hydrogen → Flash Lite)</option>
                <option value="fast">Fast (Flash Lite primary)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-announcement"
              className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1"
            >
              Site Announcement Banner (optional)
            </label>
            <input
              id="admin-announcement"
              type="text"
              value={draftAnnouncement}
              onChange={(e) => setDraftAnnouncement(e.target.value)}
              placeholder="Leave empty to hide banner"
              className="w-full px-3 py-2 rounded-lg text-xs bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={savingSettings}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-xs font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white cursor-pointer"
          >
            {savingSettings ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>Save & Apply Controls</span>
          </button>
        </div>

        {/* Per-Tool Usage Table (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1E242B] dark:text-white">
              Usage by Tool
            </h3>
            <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              Passcode source: {overview?.passcodeSource ?? "env"}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E9EC] dark:border-[#242D37] bg-[#FAFBFD] dark:bg-[#161D25] text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-4 font-semibold">Tool</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Requests</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Words</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Avg Latency</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EC] dark:divide-[#242D37]">
                {TOOL_ITEMS.map((item) => {
                  const m = overview?.toolMetrics[item.id];
                  const avg =
                    m && m.requests > 0 ? Math.round(m.totalLatencyMs / m.requests) : 0;
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[#FAFBFD] dark:hover:bg-[#161D25]"
                    >
                      <td className="py-2.5 px-4 font-medium text-[#1E242B] dark:text-white">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4A5568] dark:text-[#CBD5E1]">
                        {m?.requests ?? 0}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4A5568] dark:text-[#CBD5E1]">
                        {(m?.wordsProcessed ?? 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4A5568] dark:text-[#CBD5E1]">
                        {avg} ms
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#4A5568] dark:text-[#CBD5E1]">
                        {m?.errors ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Activity Log */}
      <div className="bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E9EC] dark:border-[#242D37] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#1E242B] dark:text-white">
            Recent API Activity ({overview?.logs.length ?? 0})
          </h3>
          {(overview?.logs.length ?? 0) > 0 && (
            <button
              type="button"
              onClick={handleResetLogs}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Logs & Metrics</span>
            </button>
          )}
        </div>

        {!overview || overview.logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
            No tool requests recorded yet in this session.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-72 quill-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E9EC] dark:border-[#242D37] bg-[#FAFBFD] dark:bg-[#161D25] text-[#64748B] dark:text-[#94A3B8]">
                  <th className="py-2.5 px-4 font-semibold">Time</th>
                  <th className="py-2.5 px-4 font-semibold">Tool</th>
                  <th className="py-2.5 px-4 font-semibold">Detail</th>
                  <th className="py-2.5 px-4 font-semibold">Model</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Words</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Latency</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E9EC] dark:divide-[#242D37]">
                {overview.logs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-[#FAFBFD] dark:hover:bg-[#161D25]"
                  >
                    <td className="py-2 px-4 font-mono tabular-nums text-[#64748B]">
                      {new Date(log.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </td>
                    <td className="py-2 px-4 font-semibold capitalize text-[#1E242B] dark:text-white">
                      {log.tool}
                    </td>
                    <td className="py-2 px-4 text-[#4A5568] dark:text-[#CBD5E1]">
                      {log.detail}
                    </td>
                    <td className="py-2 px-4 font-mono text-[#64748B] dark:text-[#94A3B8]">
                      {log.model}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">
                      {log.words}
                    </td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">
                      {log.latencyMs} ms
                    </td>
                    <td
                      className={`py-2 px-4 text-right font-semibold ${
                        log.status === "ok"
                          ? "text-[#16A34A] dark:text-[#4ADE80]"
                          : "text-[#DC2626] dark:text-[#F87171]"
                      }`}
                    >
                      {log.status === "ok" ? "OK" : "Error"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
