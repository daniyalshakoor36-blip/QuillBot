import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Copy, Eye, EyeOff, Loader2, LogOut, Mail, User, X } from "lucide-react";
import { AuthUser } from "../types/quill";
import type { AuthMode } from "./Header";
import { QuillLogo } from "./QuillLogo";

interface AuthPageProps {
  initialMode: AuthMode;
  currentUser: AuthUser | null;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onSignOut: () => void;
  onBackToWorkbench: () => void;
  gateMessage?: string;
  isModal?: boolean;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with";
              width?: number;
            }
          ) => void;
          prompt: () => void;
        };
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (res: { access_token?: string; error?: string; error_description?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

export function AuthPage({
  initialMode,
  currentUser,
  onAuthSuccess,
  onSignOut,
  onBackToWorkbench,
  gateMessage,
  isModal = false,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [googleClientId, setGoogleClientId] = useState<string>(() => {
    const baked = (import.meta.env.VITE_GOOGLE_CLIENT_ID || "")
      .trim()
      .replace(/^["']|["']$/g, "");
    return /^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(baked) ? baked : "";
  });
  const [googleConfigError, setGoogleConfigError] = useState<"missing" | "invalid_format" | null>(
    null
  );
  const [gisReady, setGisReady] = useState(false);
  const [showGoogleSetup, setShowGoogleSetup] = useState(false);
  const [copiedField, setCopiedField] = useState<"key" | "origin" | null>(null);

  const onAuthSuccessRef = useRef(onAuthSuccess);
  onAuthSuccessRef.current = onAuthSuccess;
  const initializedClientRef = useRef<string>("");

  const isRegistrationMode = mode === "signup" || mode === "register";

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg("");
    setShowGoogleSetup(false);
  }, [initialMode]);

  // Fetch authoritative public Google OAuth Client ID & validation status from server
  useEffect(() => {
    fetch("/api/auth/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        setGoogleClientId(typeof data.googleClientId === "string" ? data.googleClientId : "");
        setGoogleConfigError(data.configError ?? null);
      })
      .catch(() => {});
  }, []);

  // Load Google Identity Services script once and initialize google.accounts.id stably
  useEffect(() => {
    if (!googleClientId || currentUser) return;

    const handleIdCredential = async (response: { credential?: string }) => {
      if (!response.credential) return;
      setErrorMsg("");
      setIsGoogleLoading(true);
      try {
        const res = await fetch("/api/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: response.credential }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Google Sign-In failed.");
        onAuthSuccessRef.current(data.token, data.user);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Google Sign-In failed.");
      } finally {
        setIsGoogleLoading(false);
      }
    };

    const markReady = () => {
      if (window.google?.accounts) {
        setGisReady(true);
        if (
          window.google.accounts.id &&
          initializedClientRef.current !== googleClientId
        ) {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleIdCredential,
            auto_select: false,
          });
          initializedClientRef.current = googleClientId;
        }
      }
    };

    if (window.google?.accounts) {
      markReady();
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", markReady);
      return () => existingScript.removeEventListener("load", markReady);
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = markReady;
    script.onerror = () => {
      setErrorMsg("Unable to load Google Sign-In script. Please check network or ad blockers.");
    };
    document.head.appendChild(script);
  }, [googleClientId, currentUser]);

  const handleGoogleAuthClick = () => {
    setErrorMsg("");
    if (!googleClientId) {
      setShowGoogleSetup((prev) => !prev);
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (oauth2) {
      setIsGoogleLoading(true);
      try {
        const tokenClient = oauth2.initTokenClient({
          client_id: googleClientId,
          scope: "openid email profile",
          callback: async (tokenResponse) => {
            if (tokenResponse.error || !tokenResponse.access_token) {
              setIsGoogleLoading(false);
              setErrorMsg(
                tokenResponse.error_description ||
                  tokenResponse.error ||
                  "Google Sign-In was cancelled."
              );
              return;
            }
            try {
              const res = await fetch("/api/auth/google", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ accessToken: tokenResponse.access_token }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || "Google Sign-In failed.");
              onAuthSuccessRef.current(data.token, data.user);
            } catch (err) {
              setErrorMsg(err instanceof Error ? err.message : "Google Sign-In failed.");
            } finally {
              setIsGoogleLoading(false);
            }
          },
          error_callback: (err) => {
            setIsGoogleLoading(false);
            if (err.type === "popup_failed_to_open") {
              setErrorMsg(
                "Google Sign-In popup was blocked by your browser. Please allow popups for this site and try again."
              );
            } else if (err.type !== "popup_closed") {
              setErrorMsg(
                err.message ||
                  "Google Sign-In could not connect. Verify Authorized JavaScript origins in Google Cloud Console."
              );
            }
          },
        });
        tokenClient.requestAccessToken({ prompt: "select_account" });
      } catch (err) {
        setIsGoogleLoading(false);
        setErrorMsg(err instanceof Error ? err.message : "Unable to start Google Sign-In.");
      }
      return;
    }

    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
      return;
    }

    setErrorMsg(
      gisReady
        ? "Google Sign-In service is unavailable."
        : "Google Sign-In is still loading. Please try again in a moment."
    );
  };

  const handleCopyText = async (value: string, field: "key" | "origin") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (isRegistrationMode) {
      if (name.trim().length < 2) {
        setErrorMsg("Please enter your full name.");
        return;
      }
      if (password.length < 6) {
        setErrorMsg("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg("Passwords do not match.");
        return;
      }
    }

    setIsLoading(true);
    try {
      const endpoint = isRegistrationMode ? "/api/auth/register" : "/api/auth/login";
      const payload = isRegistrationMode
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Authentication failed.");
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setIsLoading(false);
    }
  };

  // Signed-In Account Profile View
  if (currentUser) {
    return (
      <div className="max-w-lg mx-auto my-6 bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-6 sm:p-8 shadow-xs">
        <div className="flex items-center justify-between pb-5 mb-6 border-b border-[#E5E9EC] dark:border-[#242D37]">
          <div className="flex items-center gap-3.5">
            {currentUser.picture ? (
              <img
                src={currentUser.picture}
                alt={currentUser.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-[#E5E9EC] dark:border-[#242D37]"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#ECFDF3] dark:bg-[#192F22] text-[#499557] dark:text-[#6EE787] flex items-center justify-center font-bold text-lg">
                {currentUser.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold text-[#1E242B] dark:text-white">
                {currentUser.name}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
                {currentUser.email}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-[#499557] dark:text-[#6EE787] capitalize">
            {currentUser.provider} account
          </span>
        </div>

        <div className="space-y-3 text-xs text-[#4A5568] dark:text-[#A0AEC0] mb-6">
          <div className="flex items-center justify-between py-2 border-b border-[#E5E9EC] dark:border-[#242D37]">
            <span>Account Status</span>
            <span className="font-semibold text-[#1E242B] dark:text-white">Signed In</span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#E5E9EC] dark:border-[#242D37]">
            <span>Member Since</span>
            <span className="font-mono tabular-nums text-[#1E242B] dark:text-white">
              {new Date(currentUser.createdAt).toLocaleDateString()}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToWorkbench}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Workbench</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold border border-[#D8DFE5] dark:border-[#2C3744] text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#2A1215] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  const headingTitle =
    mode === "signin"
      ? "Sign in to QuillBot"
      : mode === "signup"
        ? "Sign up for QuillBot"
        : "Register your account";

  const headingSubtitle =
    mode === "signin"
      ? "Welcome back to your writing workbench"
      : "Create your account to save preferences across tools";

  const submitLabel =
    mode === "signin" ? "Sign In" : mode === "signup" ? "Sign Up" : "Register Account";

  return (
    <div
      className={`w-full max-w-md mx-auto bg-white dark:bg-[#131920] border border-[#E5E9EC] dark:border-[#242D37] rounded-xl p-6 sm:p-8 ${
        isModal ? "shadow-2xl max-h-[92vh] overflow-y-auto" : "my-4 shadow-xs"
      }`}
    >
      {/* Brand & Title */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <QuillLogo className="w-8 h-8" />
          <div>
            <h2 className="text-lg font-bold text-[#1E242B] dark:text-white">
              {headingTitle}
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">
              {headingSubtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onBackToWorkbench}
          aria-label="Close"
          className="p-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#1E242B] dark:hover:text-white hover:bg-[#F1F5F9] dark:hover:bg-[#1C252F] cursor-pointer"
        >
          {isModal ? <X className="w-4 h-4" /> : "Back"}
        </button>
      </div>

      {gateMessage && (
        <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#ECFDF3] dark:bg-[#192F22] border border-[#499557]/30 text-xs font-medium text-[#1F6A30] dark:text-[#86EFAC]">
          {gateMessage}
        </div>
      )}

      {/* 3-Option Mode Switcher: Sign In | Sign Up | Register */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#F1F5F9] dark:bg-[#1C252F] mb-5">
        {(
          [
            { id: "signin", label: "Sign In" },
            { id: "signup", label: "Sign Up" },
            { id: "register", label: "Register" },
          ] as Array<{ id: AuthMode; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              setErrorMsg("");
            }}
            className={`py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              mode === tab.id
                ? "bg-white dark:bg-[#131920] text-[#499557] dark:text-[#6EE787] shadow-xs"
                : "text-[#4A5568] dark:text-[#A0AEC0] hover:text-[#1E242B] dark:hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Email / Password Form */}
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {isRegistrationMode && (
          <div>
            <label
              htmlFor="auth-name"
              className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1"
            >
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg text-sm bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#499557]"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full pl-9 pr-3 py-2.5 rounded-lg text-sm bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#499557]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegistrationMode ? "At least 6 characters" : "Enter your password"}
              className="w-full pl-3.5 pr-10 py-2.5 rounded-lg text-sm bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#499557]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1E242B] dark:hover:text-white cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isRegistrationMode && (
          <div>
            <label
              htmlFor="auth-confirm"
              className="block text-xs font-semibold text-[#1E242B] dark:text-white mb-1"
            >
              Confirm Password
            </label>
            <input
              id="auth-confirm"
              type={showPassword ? "text" : "password"}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-[#F8FAFB] dark:bg-[#1A222C] border border-[#D8DFE5] dark:border-[#2C3744] text-[#1E242B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#499557]"
            />
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1215] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold bg-[#499557] hover:bg-[#3B8249] disabled:opacity-60 text-white transition-colors cursor-pointer mt-2"
        >
          {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{submitLabel}</span>
        </button>
      </form>

      {/* Divider */}
      <div className="relative flex items-center my-5">
        <div className="flex-grow border-t border-[#E5E9EC] dark:border-[#242D37]" />
        <span className="px-3 text-xs text-[#94A3B8]">or</span>
        <div className="flex-grow border-t border-[#E5E9EC] dark:border-[#242D37]" />
      </div>

      {/* Google Sign-In / Register Option BELOW the Form */}
      <div>
        <button
          type="button"
          onClick={handleGoogleAuthClick}
          disabled={isGoogleLoading || isLoading}
          className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg text-sm font-semibold border border-[#D8DFE5] dark:border-[#2C3744] bg-white dark:bg-[#1A222C] text-[#1E242B] dark:text-white hover:bg-[#F8FAFB] dark:hover:bg-[#222C38] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isGoogleLoading ? (
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          ) : (
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
          )}
          <span>
            {isGoogleLoading
              ? "Connecting to Google..."
              : isRegistrationMode
                ? "Register with Google"
                : "Sign in with Google"}
          </span>
        </button>

        {showGoogleSetup && !googleClientId && (
          <div className="mt-3 p-3.5 rounded-lg border border-[#FDE68A] dark:border-[#78350F] bg-[#FFFBEB] dark:bg-[#291D0B] text-xs text-[#92400E] dark:text-[#FCD34D] space-y-2 leading-relaxed">
            {googleConfigError === "invalid_format" ? (
              <p className="font-semibold text-[#B45309] dark:text-[#FDE68A]">
                Invalid secret detected: VITE_GOOGLE_CLIENT_ID currently holds a URL or invalid string instead of a Google Client ID.
              </p>
            ) : (
              <p className="font-semibold">
                Connect Google Sign-In in Google AI Studio:
              </p>
            )}
            <ol className="list-decimal list-inside space-y-1">
              <li>
                In Google Cloud Console → <strong>APIs &amp; Services → Credentials</strong>, create an{" "}
                <strong>OAuth 2.0 Client ID (Web application)</strong> and add this Authorized JavaScript origin:
                <div className="mt-1 flex items-center gap-1.5">
                  <code className="flex-1 px-2 py-1 rounded bg-white/80 dark:bg-black/30 font-mono text-[11px] break-all">
                    {typeof window !== "undefined" ? window.location.origin : ""}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        typeof window !== "undefined" ? window.location.origin : "",
                        "origin"
                      )
                    }
                    className="px-2 py-1 rounded bg-white/80 dark:bg-black/30 font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedField === "origin" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>Copy</span>
                  </button>
                </div>
              </li>
              <li>
                In Google AI Studio, open <strong>Settings → Secrets</strong> and set{" "}
                <button
                  type="button"
                  onClick={() => handleCopyText("VITE_GOOGLE_CLIENT_ID", "key")}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/80 dark:bg-black/30 font-mono text-[11px] underline cursor-pointer"
                >
                  <span>VITE_GOOGLE_CLIENT_ID</span>
                  {copiedField === "key" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>{" "}
                to your Client ID ending in <code className="font-mono text-[11px]">.apps.googleusercontent.com</code> (not your website URL).
              </li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
