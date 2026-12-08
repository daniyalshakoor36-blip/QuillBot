import "dotenv/config";
import crypto from "crypto";
import express, { NextFunction, Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  GenerateContentParameters,
  GenerateContentResponse,
  GoogleGenAI,
  ThinkingLevel,
  Type,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = "gemini-4-hydrogen";
const FALLBACK_MODEL = "gemini-3.1-flash-lite";

// Ephemeral in-memory signing secret fallback if ADMIN_SESSION_SECRET is not provided in env
const SESSION_SIGNING_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

type ToolKey =
  | "paraphraser"
  | "grammar"
  | "detector"
  | "humanizer"
  | "summarizer"
  | "translator"
  | "citation";

interface ToolStats {
  requests: number;
  errors: number;
  wordsProcessed: number;
  totalLatencyMs: number;
}

interface ActivityLogEntry {
  id: string;
  tool: ToolKey;
  detail: string;
  words: number;
  model: string;
  latencyMs: number;
  status: "ok" | "error";
  timestamp: number;
}

interface AdminSettings {
  disabledTools: ToolKey[];
  maxWords: number;
  routingMode: "auto" | "fast";
  announcement: string;
}

const VALID_TOOLS: ToolKey[] = [
  "paraphraser",
  "grammar",
  "detector",
  "humanizer",
  "summarizer",
  "translator",
  "citation",
];

// Server-side admin & user runtime state
let claimedAdminCred: { salt: string; hashHex: string } | null = null;
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

interface UserRecord {
  id: string;
  name: string;
  email: string;
  picture: string;
  provider: "email" | "google";
  salt?: string;
  hashHex?: string;
  createdAt: number;
}

const usersByEmail = new Map<string, UserRecord>();

const adminSettings: AdminSettings = {
  disabledTools: [],
  maxWords: 2000,
  routingMode: "auto",
  announcement: "",
};

const toolMetrics: Record<ToolKey, ToolStats> = {
  paraphraser: { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 },
  grammar: { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 },
  detector: { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 },
  humanizer: { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 },
  summarizer: { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 },
  translator: { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 },
  citation: { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 },
};

const activityLogs: ActivityLogEntry[] = [];

function recordToolActivity(entry: Omit<ActivityLogEntry, "id" | "timestamp">) {
  const stats = toolMetrics[entry.tool];
  if (stats) {
    stats.requests += 1;
    if (entry.status === "error") stats.errors += 1;
    stats.wordsProcessed += entry.words;
    stats.totalLatencyMs += entry.latencyMs;
  }
  activityLogs.unshift({
    ...entry,
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
  });
  if (activityLogs.length > 80) {
    activityLogs.length = 80;
  }
}

function getPasscodeStatus(): {
  configured: boolean;
  source: "env" | "claimed" | "unclaimed";
} {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return { configured: true, source: "env" };
  }
  if (claimedAdminCred) {
    return { configured: true, source: "claimed" };
  }
  return { configured: false, source: "unclaimed" };
}

function verifyPasscode(candidate: string): boolean {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass && envPass.length > 0) {
    const a = crypto.createHash("sha256").update(candidate).digest();
    const b = crypto.createHash("sha256").update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  if (claimedAdminCred) {
    const derived = crypto.scryptSync(candidate, claimedAdminCred.salt, 64);
    const stored = Buffer.from(claimedAdminCred.hashHex, "hex");
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  }
  return false;
}

function issueAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const payload = Buffer.from(
    JSON.stringify({ role: "admin", exp: expiresAt, nonce: crypto.randomBytes(8).toString("hex") })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === "admin" && typeof decoded.exp === "number" && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Admin authentication required." });
  }
  const token = auth.slice(7).trim();
  if (!verifyAdminToken(token)) {
    return res.status(401).json({ error: "Invalid or expired admin session." });
  }
  return next();
}

function issueUserToken(user: UserRecord): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({
      role: "user",
      uid: user.id,
      email: user.email,
      exp: expiresAt,
      nonce: crypto.randomBytes(8).toString("hex"),
    })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyUserToken(token: string): { uid: string; email: string } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string;
      uid?: string;
      email?: string;
      exp?: number;
    };
    if (
      decoded.role === "user" &&
      decoded.uid &&
      decoded.email &&
      typeof decoded.exp === "number" &&
      decoded.exp > Date.now()
    ) {
      return { uid: decoded.uid, email: decoded.email };
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    picture: user.picture,
    provider: user.provider,
    createdAt: user.createdAt,
  };
}

function requireUser(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Please sign up, register, or sign in to continue.",
      requiresAuth: true,
    });
  }
  const token = auth.slice(7).trim();
  const decoded = verifyUserToken(token);
  if (!decoded || !usersByEmail.has(decoded.email)) {
    return res.status(401).json({
      error: "Session expired or invalid. Please sign in again.",
      requiresAuth: true,
    });
  }
  return next();
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 6) {
    return false;
  }
  entry.count += 1;
  return true;
}

function countInputWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function enforceToolGuard(tool: ToolKey, text: string | undefined, res: Response): boolean {
  if (adminSettings.disabledTools.includes(tool)) {
    res.status(403).json({
      error: `The ${tool} tool is temporarily paused by the site administrator.`,
    });
    return false;
  }
  if (typeof text === "string" && countInputWords(text) > adminSettings.maxWords) {
    res.status(400).json({
      error: `Input exceeds the administrator word limit (${adminSettings.maxWords} words max).`,
    });
    return false;
  }
  return true;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractReadableError(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) return String(parsed.error.message);
  } catch {
    // Not a JSON string
  }
  return raw;
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("500") ||
    msg.includes("INTERNAL") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT")
  );
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms (503 UNAVAILABLE)`)),
      ms
    );
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, "model">
): Promise<{ response: GenerateContentResponse; modelUsed: string; latencyMs: number }> {
  const attempts: Array<{ model: string; delayMs: number; timeoutMs: number }> =
    adminSettings.routingMode === "fast"
      ? [
          { model: FALLBACK_MODEL, delayMs: 0, timeoutMs: 12000 },
          { model: PRIMARY_MODEL, delayMs: 200, timeoutMs: 12000 },
        ]
      : [
          { model: PRIMARY_MODEL, delayMs: 0, timeoutMs: 10000 },
          { model: FALLBACK_MODEL, delayMs: 150, timeoutMs: 12000 },
          { model: FALLBACK_MODEL, delayMs: 600, timeoutMs: 15000 },
        ];

  const startedAt = Date.now();
  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      const nextConfig = { ...(params.config ?? {}) };
      if (attempt.model === FALLBACK_MODEL) {
        delete nextConfig.thinkingConfig;
      }
      const response = await withTimeout(
        ai.models.generateContent({
          ...params,
          config: nextConfig,
          model: attempt.model,
        }),
        attempt.timeoutMs,
        attempt.model
      );
      return {
        response,
        modelUsed: attempt.model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) {
        throw err;
      }
      console.warn(
        `[Gemini] Transient error on ${attempt.model}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
  throw lastError;
}

function handleApiError(res: Response, error: unknown, context: string) {
  console.error(`[${context}] Error:`, error);
  const rawMessage =
    error instanceof Error ? error.message : "An unexpected AI service error occurred.";
  const message = extractReadableError(rawMessage);

  if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
    return res.status(403).json({
      error: "Invalid or missing Gemini API key. Please verify GEMINI_API_KEY in Settings > Secrets.",
    });
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    return res.status(429).json({
      error: "Rate limit reached. Please wait a few seconds and try again.",
    });
  }
  if (message.includes("503") || message.includes("UNAVAILABLE") || message.includes("high demand")) {
    return res.status(503).json({
      error: "The AI service is temporarily busy due to high demand. Please click retry in a moment.",
    });
  }
  return res.status(500).json({ error: message });
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // fall through
      }
    }
    console.warn("[safeJsonParse] Failed to parse:", cleaned.slice(0, 200), err);
    return fallback;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Public site runtime config (non-sensitive)
  app.get("/api/config", (_req: Request, res: Response) => {
    return res.json({
      disabledTools: adminSettings.disabledTools,
      maxWords: adminSettings.maxWords,
      announcement: adminSettings.announcement,
    });
  });

  function isValidGoogleClientId(value: string): boolean {
    return /^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(value);
  }

  function getGoogleClientConfig(): {
    googleClientId: string;
    configError: "missing" | "invalid_format" | null;
  } {
    const raw = (
      process.env.VITE_GOOGLE_CLIENT_ID ||
      process.env.GOOGLE_CLIENT_ID ||
      process.env.GOOGLE_OAUTH_CLIENT_ID ||
      ""
    )
      .trim()
      .replace(/^["']|["']$/g, "");

    if (!raw) {
      return { googleClientId: "", configError: "missing" };
    }
    if (!isValidGoogleClientId(raw)) {
      return { googleClientId: "", configError: "invalid_format" };
    }
    return { googleClientId: raw, configError: null };
  }

  // Public auth config (exposes only validated public Google OAuth Client ID)
  app.get("/api/auth/config", (_req: Request, res: Response) => {
    const { googleClientId, configError } = getGoogleClientConfig();
    return res.json({
      googleClientId,
      configError,
    });
  });

  // User Sign Up (Email + Password)
  app.post("/api/auth/register", (req: Request, res: Response) => {
    const clientIp = req.ip || "local";
    if (!checkRateLimit(`reg:${clientIp}`)) {
      return res.status(429).json({
        error: "Too many sign-up attempts. Please wait a minute and try again.",
      });
    }

    const { name, email, password } = req.body ?? {};
    const cleanName = typeof name === "string" ? name.trim() : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanPassword = typeof password === "string" ? password : "";

    if (cleanName.length < 2 || cleanName.length > 80) {
      return res.status(400).json({ error: "Please enter your full name (2–80 characters)." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (cleanPassword.length < 6 || cleanPassword.length > 128) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }

    if (usersByEmail.has(cleanEmail)) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const hashHex = crypto.scryptSync(cleanPassword, salt, 64).toString("hex");
    const user: UserRecord = {
      id: `usr-${crypto.randomBytes(6).toString("hex")}`,
      name: cleanName,
      email: cleanEmail,
      picture: "",
      provider: "email",
      salt,
      hashHex,
      createdAt: Date.now(),
    };
    usersByEmail.set(cleanEmail, user);

    const { token, expiresAt } = issueUserToken(user);
    return res.status(201).json({ token, expiresAt, user: sanitizeUser(user) });
  });

  // User Sign In (Email + Password)
  app.post("/api/auth/login", (req: Request, res: Response) => {
    const clientIp = req.ip || "local";
    if (!checkRateLimit(`auth:${clientIp}`)) {
      return res.status(429).json({
        error: "Too many sign-in attempts. Please wait a minute and try again.",
      });
    }

    const { email, password } = req.body ?? {};
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanPassword = typeof password === "string" ? password : "";

    const user = usersByEmail.get(cleanEmail);
    if (!user || !user.salt || !user.hashHex) {
      return res.status(401).json({
        error:
          user && user.provider === "google"
            ? "This account uses Google Sign-In. Please continue with Google."
            : "Invalid email or password.",
      });
    }

    const derived = crypto.scryptSync(cleanPassword, user.salt, 64);
    const stored = Buffer.from(user.hashHex, "hex");
    if (derived.length !== stored.length || !crypto.timingSafeEqual(derived, stored)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    loginAttempts.delete(`auth:${clientIp}`);
    const { token, expiresAt } = issueUserToken(user);
    return res.json({ token, expiresAt, user: sanitizeUser(user) });
  });

  // Google Sign-In / Registration (verifies Google ID Token or OAuth2 Access Token from GIS)
  app.post("/api/auth/google", async (req: Request, res: Response) => {
    try {
      const clientIp = req.ip || "local";
      if (!checkRateLimit(`google:${clientIp}`)) {
        return res.status(429).json({
          error: "Too many Google Sign-In attempts. Please wait a minute and try again.",
        });
      }

      const { googleClientId, configError } = getGoogleClientConfig();
      if (!googleClientId) {
        return res.status(400).json({
          error:
            configError === "invalid_format"
              ? "VITE_GOOGLE_CLIENT_ID is invalid. Paste your Google OAuth Client ID ending in .apps.googleusercontent.com (not a website URL or Client Secret)."
              : "Google Sign-In is not configured yet. Add VITE_GOOGLE_CLIENT_ID in Settings > Secrets.",
        });
      }

      const { idToken, accessToken } = req.body ?? {};
      let verifiedEmail = "";
      let verifiedName = "";
      let verifiedPicture = "";

      if (typeof idToken === "string" && idToken.trim()) {
        const verifyRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`
        );
        const tokenInfo = (await verifyRes.json()) as {
          aud?: string;
          azp?: string;
          email?: string;
          email_verified?: string | boolean;
          name?: string;
          picture?: string;
        };
        const isEmailVerified =
          tokenInfo.email_verified === true || tokenInfo.email_verified === "true";
        const matchesClient =
          tokenInfo.aud === googleClientId || tokenInfo.azp === googleClientId;

        if (!verifyRes.ok || !matchesClient || !isEmailVerified) {
          return res.status(401).json({
            error: "Could not verify Google account credential for this OAuth Client ID.",
          });
        }
        verifiedEmail = (tokenInfo.email || "").trim().toLowerCase();
        verifiedName = (tokenInfo.name || "").trim();
        verifiedPicture = (tokenInfo.picture || "").trim();
      } else if (typeof accessToken === "string" && accessToken.trim()) {
        const cleanAccess = accessToken.trim();
        const tokenRes = await fetch(
          `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(cleanAccess)}`
        );
        const tokenMeta = (await tokenRes.json()) as {
          aud?: string;
          azp?: string;
        };
        if (
          !tokenRes.ok ||
          (tokenMeta.aud !== googleClientId && tokenMeta.azp !== googleClientId)
        ) {
          return res.status(401).json({
            error: "Google OAuth token does not match configured Client ID.",
          });
        }

        const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${cleanAccess}` },
        });
        const profile = (await profileRes.json()) as {
          email?: string;
          email_verified?: boolean | string;
          name?: string;
          picture?: string;
        };
        const isEmailVerified =
          profile.email_verified === true || profile.email_verified === "true";
        if (!profileRes.ok || !isEmailVerified) {
          return res.status(401).json({
            error: "Could not verify Google account profile.",
          });
        }
        verifiedEmail = (profile.email || "").trim().toLowerCase();
        verifiedName = (profile.name || "").trim();
        verifiedPicture = (profile.picture || "").trim();
      } else {
        return res.status(400).json({ error: "Missing Google credential token." });
      }

      if (!verifiedEmail) {
        return res.status(401).json({ error: "Google account email missing." });
      }

      const existing = usersByEmail.get(verifiedEmail);
      const user: UserRecord = existing
        ? {
            ...existing,
            name: verifiedName || existing.name,
            picture: verifiedPicture || existing.picture,
          }
        : {
            id: `usr-${crypto.randomBytes(6).toString("hex")}`,
            name: verifiedName || verifiedEmail.split("@")[0],
            email: verifiedEmail,
            picture: verifiedPicture,
            provider: "google",
            createdAt: Date.now(),
          };

      usersByEmail.set(verifiedEmail, user);
      const { token, expiresAt } = issueUserToken(user);
      return res.json({ token, expiresAt, user: sanitizeUser(user) });
    } catch (err) {
      console.error("[auth/google] Error:", err);
      return res.status(500).json({ error: "Failed to verify Google Sign-In." });
    }
  });

  // Fetch active authenticated user profile
  app.get("/api/auth/me", (req: Request, res: Response) => {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Not signed in." });
    }
    const decoded = verifyUserToken(auth.slice(7).trim());
    if (!decoded) {
      return res.status(401).json({ error: "Session expired." });
    }
    const user = usersByEmail.get(decoded.email);
    if (!user) {
      return res.status(401).json({ error: "Account not found." });
    }
    return res.json({ user: sanitizeUser(user) });
  });

  // Admin auth status
  app.get("/api/admin/status", (_req: Request, res: Response) => {
    return res.json(getPasscodeStatus());
  });

  // One-time admin passcode bootstrap when ADMIN_PASSCODE env is unset
  app.post("/api/admin/claim", (req: Request, res: Response) => {
    const status = getPasscodeStatus();
    if (status.configured) {
      return res.status(409).json({
        error: "Admin passcode is already configured. Please sign in.",
      });
    }
    const { passcode } = req.body ?? {};
    if (typeof passcode !== "string" || passcode.trim().length < 4 || passcode.length > 64) {
      return res.status(400).json({
        error: "Passcode must be between 4 and 64 characters.",
      });
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const hashHex = crypto.scryptSync(passcode.trim(), salt, 64).toString("hex");
    claimedAdminCred = { salt, hashHex };
    const { token, expiresAt } = issueAdminToken();
    return res.json({ token, expiresAt, source: "claimed" });
  });

  // Admin login
  app.post("/api/admin/login", (req: Request, res: Response) => {
    const clientIp = req.ip || "local";
    if (!checkRateLimit(clientIp)) {
      return res.status(429).json({
        error: "Too many login attempts. Please wait 1 minute and try again.",
      });
    }
    const status = getPasscodeStatus();
    if (!status.configured) {
      return res.status(400).json({
        error: "Admin passcode is not configured yet.",
      });
    }
    const { passcode } = req.body ?? {};
    if (typeof passcode !== "string" || !passcode.trim()) {
      return res.status(400).json({ error: "Enter the admin passcode." });
    }
    if (!verifyPasscode(passcode.trim())) {
      return res.status(401).json({ error: "Incorrect admin passcode." });
    }
    loginAttempts.delete(clientIp);
    const { token, expiresAt } = issueAdminToken();
    return res.json({ token, expiresAt, source: status.source });
  });

  // Protected Admin overview
  app.get("/api/admin/overview", requireAdmin, (_req: Request, res: Response) => {
    const totals = Object.values(toolMetrics).reduce(
      (acc, cur) => {
        acc.totalRequests += cur.requests;
        acc.totalErrors += cur.errors;
        acc.totalWords += cur.wordsProcessed;
        acc.totalLatency += cur.totalLatencyMs;
        return acc;
      },
      { totalRequests: 0, totalErrors: 0, totalWords: 0, totalLatency: 0 }
    );

    const avgLatencyMs =
      totals.totalRequests > 0 ? Math.round(totals.totalLatency / totals.totalRequests) : 0;

    return res.json({
      passcodeSource: getPasscodeStatus().source,
      settings: adminSettings,
      summary: {
        totalRequests: totals.totalRequests,
        totalErrors: totals.totalErrors,
        totalWords: totals.totalWords,
        avgLatencyMs,
        totalUsers: usersByEmail.size,
      },
      users: Array.from(usersByEmail.values()).map(sanitizeUser),
      toolMetrics,
      logs: activityLogs,
    });
  });

  // Protected Admin settings update
  app.put("/api/admin/settings", requireAdmin, (req: Request, res: Response) => {
    const { disabledTools, maxWords, routingMode, announcement } = req.body ?? {};

    if (Array.isArray(disabledTools)) {
      adminSettings.disabledTools = disabledTools.filter((t): t is ToolKey =>
        VALID_TOOLS.includes(t as ToolKey)
      );
    }
    if (typeof maxWords === "number" && Number.isFinite(maxWords)) {
      adminSettings.maxWords = Math.max(50, Math.min(10000, Math.round(maxWords)));
    }
    if (routingMode === "auto" || routingMode === "fast") {
      adminSettings.routingMode = routingMode;
    }
    if (typeof announcement === "string") {
      adminSettings.announcement = announcement.trim().slice(0, 240);
    }

    return res.json({ settings: adminSettings });
  });

  // Protected Admin clear logs
  app.post("/api/admin/reset-logs", requireAdmin, (_req: Request, res: Response) => {
    activityLogs.length = 0;
    for (const key of VALID_TOOLS) {
      toolMetrics[key] = { requests: 0, errors: 0, wordsProcessed: 0, totalLatencyMs: 0 };
    }
    return res.json({ ok: true });
  });

  // 1. Paraphraser Endpoint
  app.post("/api/paraphrase", requireUser, async (req: Request, res: Response) => {
    const started = Date.now();
    const text = req.body?.text;
    const mode = req.body?.mode || "Standard";
    try {
      const { synonymLevel = 2, frozenWords = [], language = "English (US)" } = req.body ?? {};

      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Please enter text to paraphrase." });
      }
      if (!enforceToolGuard("paraphraser", text, res)) return;

      const levelDescriptions: Record<number, string> = {
        1: "Minimal vocabulary replacement: keep most original phrasing intact and change only essential words.",
        2: "Balanced synonym replacement: natural rewording with clear fluency and accurate meaning.",
        3: "Rich rephrasing: noticeably restructure clauses and elevate vocabulary variety.",
        4: "Maximum creative transformation: deeply restructure sentences and replace almost all non-frozen vocabulary while keeping exact core meaning.",
      };

      const modeInstructions: Record<string, string> = {
        Standard: "Rewrite reliably in a clear, natural, balanced tone that preserves the original meaning.",
        Fluency: "Prioritize smooth grammar, readability, and natural flow while fixing awkward phrasing.",
        Natural: "Write in an authentic, conversational, human-sounding voice with effortless phrasing.",
        Formal: "Adopt a polished, professional, and sophisticated tone suitable for executive or official writing.",
        Academic: "Use scholarly precision, objective tone, discipline-appropriate vocabulary, and formal syntax.",
        Simple: "Simplify complex ideas into plain, accessible, easy-to-read language for any audience.",
        Creative: "Express the ideas with vivid imagery, varied rhythm, and expressive phrasing.",
        Expand: "Elaborate with helpful clarity, descriptive nuance, and fuller sentence structure (~25-40% longer).",
        Shorten: "Condense the text sharply to its core message without losing essential facts (~25-40% shorter).",
      };

      const frozenRule =
        Array.isArray(frozenWords) && frozenWords.length > 0
          ? `CRITICAL CONSTRAINT: Keep these exact frozen words/phrases completely unchanged verbatim in the output: ${frozenWords.join(", ")}.`
          : "";

      const ai = getAiClient();
      const { response, modelUsed, latencyMs } = await generateWithRetry(ai, {
        contents: `Target Language/Dialect: ${language}\nMode: ${mode}\nSynonym Intensity (1-4): ${synonymLevel}\n\nOriginal Text:\n"""\n${text.trim()}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are QuillBot's precision paraphrasing engine.
${modeInstructions[mode] ?? modeInstructions.Standard}
${levelDescriptions[Number(synonymLevel)] ?? levelDescriptions[2]}
${frozenRule}
Preserve paragraph breaks from the original text.
Return JSON with:
1. "paraphrasedText": the complete rewritten text.
2. "wordSynonyms": up to 18 notable content words from your paraphrasedText (lowercase key word) paired with 4-6 context-fitting alternative synonyms so users can click words to swap them.
3. "readabilityNote": one concise phrase describing the output style (e.g., "Clear academic tone", "Concise business English").`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["paraphrasedText", "readabilityNote", "wordSynonyms"],
            properties: {
              paraphrasedText: { type: Type.STRING },
              readabilityNote: { type: Type.STRING },
              wordSynonyms: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ["word", "alternatives"],
                  properties: {
                    word: { type: Type.STRING },
                    alternatives: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        paraphrasedText: "",
        readabilityNote: `${mode} rewrite`,
        wordSynonyms: [] as Array<{ word: string; alternatives: string[] }>,
      });

      if (!parsed.paraphrasedText) {
        recordToolActivity({
          tool: "paraphraser",
          detail: `${mode} (${language})`,
          words: countInputWords(text),
          model: modelUsed,
          latencyMs,
          status: "error",
        });
        return res.status(502).json({ error: "Failed to generate paraphrase output." });
      }

      recordToolActivity({
        tool: "paraphraser",
        detail: `${mode} · Level ${synonymLevel}`,
        words: countInputWords(text),
        model: modelUsed,
        latencyMs,
        status: "ok",
      });

      return res.json(parsed);
    } catch (error) {
      recordToolActivity({
        tool: "paraphraser",
        detail: `${mode} failed`,
        words: typeof text === "string" ? countInputWords(text) : 0,
        model: PRIMARY_MODEL,
        latencyMs: Date.now() - started,
        status: "error",
      });
      return handleApiError(res, error, "paraphrase");
    }
  });

  // 2. On-demand Word Synonyms Endpoint
  app.post("/api/synonyms", requireUser, async (req: Request, res: Response) => {
    try {
      const { word, sentence, mode = "Standard" } = req.body ?? {};
      if (typeof word !== "string" || !word.trim()) {
        return res.status(400).json({ error: "Word is required." });
      }

      const ai = getAiClient();
      const { response } = await generateWithRetry(ai, {
        contents: `Sentence: "${sentence || word}"\nTarget word to replace: "${word.trim()}"\nWriting mode: ${mode}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "Provide 6-8 accurate, grammatically matching contextual synonyms or short replacement phrases that fit directly in place of the target word inside the given sentence without breaking grammar or capitalization.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["synonyms"],
            properties: {
              synonyms: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, { synonyms: [] as string[] });
      return res.json(parsed);
    } catch (error) {
      return handleApiError(res, error, "synonyms");
    }
  });

  // 3. Sentence Rephrase Alternatives Endpoint
  app.post("/api/rephrase-sentence", requireUser, async (req: Request, res: Response) => {
    try {
      const { sentence, action = "rephrase", mode = "Standard" } = req.body ?? {};
      if (typeof sentence !== "string" || !sentence.trim()) {
        return res.status(400).json({ error: "Sentence is required." });
      }

      const ai = getAiClient();
      const { response } = await generateWithRetry(ai, {
        contents: `Sentence: "${sentence.trim()}"\nRequested Action: ${action}\nTone/Mode: ${mode}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "Generate 3 distinct, high-quality alternative ways to write this single sentence matching the requested action (rephrase, shorten, expand, or formal) while preserving exact meaning.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["alternatives"],
            properties: {
              alternatives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, { alternatives: [] as string[] });
      return res.json(parsed);
    } catch (error) {
      return handleApiError(res, error, "rephrase-sentence");
    }
  });

  // 4. Grammar Checker Endpoint
  app.post("/api/grammar", requireUser, async (req: Request, res: Response) => {
    const started = Date.now();
    const text = req.body?.text;
    const dialect = req.body?.dialect || "English (US)";
    try {
      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Please enter text to check grammar." });
      }
      if (!enforceToolGuard("grammar", text, res)) return;

      const ai = getAiClient();
      const { response, modelUsed, latencyMs } = await generateWithRetry(ai, {
        contents: `Dialect: ${dialect}\n\nText to proofread:\n"""\n${text}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are an expert proofreader and copy editor for ${dialect}.
Analyze the user's text for spelling, grammar, punctuation, and clarity/conciseness issues.
Return JSON with:
- "correctedText": the fully corrected version of the text preserving paragraph structure.
- "toneSummary": a concise 2-3 word tone description (e.g., "Informative, Direct").
- "readabilityLevel": e.g. "College Level" or "General Audience".
- "issues": array of specific errors found. Each issue must include:
  - "original": the EXACT verbatim substring from the input text that contains the error (must match character-for-character so it can be highlighted inline).
  - "suggestion": the replacement string.
  - "category": one of "Grammar", "Spelling", "Punctuation", or "Clarity".
  - "explanation": clear 1-sentence reason for the fix.
If there are no errors, return an empty issues array and identical correctedText.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["correctedText", "toneSummary", "readabilityLevel", "issues"],
            properties: {
              correctedText: { type: Type.STRING },
              toneSummary: { type: Type.STRING },
              readabilityLevel: { type: Type.STRING },
              issues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ["original", "suggestion", "category", "explanation"],
                  properties: {
                    original: { type: Type.STRING },
                    suggestion: { type: Type.STRING },
                    category: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        correctedText: text,
        toneSummary: "Clear",
        readabilityLevel: "Standard",
        issues: [] as Array<{
          original: string;
          suggestion: string;
          category: string;
          explanation: string;
        }>,
      });

      const usedRanges: Array<[number, number]> = [];
      const enrichedIssues = (parsed.issues ?? [])
        .map((issue, idx) => {
          if (!issue.original || issue.original === issue.suggestion) return null;
          let searchStart = 0;
          let foundIdx = -1;
          while (searchStart < text.length) {
            const candidate = text.indexOf(issue.original, searchStart);
            if (candidate === -1) break;
            const end = candidate + issue.original.length;
            const overlaps = usedRanges.some(([s, e]) => candidate < e && end > s);
            if (!overlaps) {
              foundIdx = candidate;
              usedRanges.push([candidate, end]);
              break;
            }
            searchStart = candidate + 1;
          }
          if (foundIdx === -1) return null;
          return {
            id: `issue-${idx}-${foundIdx}`,
            original: issue.original,
            suggestion: issue.suggestion,
            category: ["Grammar", "Spelling", "Punctuation", "Clarity"].includes(issue.category)
              ? issue.category
              : "Grammar",
            explanation: issue.explanation,
            startIndex: foundIdx,
            endIndex: foundIdx + issue.original.length,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => a.startIndex - b.startIndex);

      recordToolActivity({
        tool: "grammar",
        detail: `${dialect} · ${enrichedIssues.length} issues`,
        words: countInputWords(text),
        model: modelUsed,
        latencyMs,
        status: "ok",
      });

      return res.json({
        correctedText: parsed.correctedText || text,
        toneSummary: parsed.toneSummary || "Neutral",
        readabilityLevel: parsed.readabilityLevel || "General",
        issues: enrichedIssues,
      });
    } catch (error) {
      recordToolActivity({
        tool: "grammar",
        detail: `${dialect} failed`,
        words: typeof text === "string" ? countInputWords(text) : 0,
        model: PRIMARY_MODEL,
        latencyMs: Date.now() - started,
        status: "error",
      });
      return handleApiError(res, error, "grammar");
    }
  });

  // 5. Summarizer Endpoint
  app.post("/api/summarize", requireUser, async (req: Request, res: Response) => {
    const started = Date.now();
    const text = req.body?.text;
    const format = req.body?.format || "bullets";
    const length = req.body?.length || "medium";
    try {
      const keywords = req.body?.keywords || "";
      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Please enter text to summarize." });
      }
      if (!enforceToolGuard("summarizer", text, res)) return;

      const lengthMap: Record<string, string> = {
        short: "Very concise (around 15-20% of original length; 3-4 bullets or 1 short paragraph).",
        medium: "Balanced coverage (around 30-35% of original length; 5-6 bullets or 2 clear paragraphs).",
        long: "Comprehensive distillation (around 45-55% of original length; 7-9 detailed bullets or 3 paragraphs).",
      };

      const ai = getAiClient();
      const { response, modelUsed, latencyMs } = await generateWithRetry(ai, {
        contents: `Format: ${format}\nLength: ${length}\nFocus Keywords: ${keywords || "None specified"}\n\nSource Text:\n"""\n${text.trim()}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are a precision document summarizer.
Length guideline: ${lengthMap[length] ?? lengthMap.medium}
${keywords ? `Prioritize information related to these focus keywords: ${keywords}.` : ""}
Return JSON with:
- "paragraph": a cohesive prose summary (always populate this).
- "bullets": an array of crisp key-sentence takeaways (always populate 3-9 items depending on length).
- "keyTakeaway": one single crisp thesis sentence capturing the core point.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["paragraph", "bullets", "keyTakeaway"],
            properties: {
              paragraph: { type: Type.STRING },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              keyTakeaway: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        paragraph: "",
        bullets: [] as string[],
        keyTakeaway: "",
      });

      recordToolActivity({
        tool: "summarizer",
        detail: `${format} · ${length}`,
        words: countInputWords(text),
        model: modelUsed,
        latencyMs,
        status: "ok",
      });

      return res.json(parsed);
    } catch (error) {
      recordToolActivity({
        tool: "summarizer",
        detail: `${format} failed`,
        words: typeof text === "string" ? countInputWords(text) : 0,
        model: PRIMARY_MODEL,
        latencyMs: Date.now() - started,
        status: "error",
      });
      return handleApiError(res, error, "summarize");
    }
  });

  // 6. AI Detector Endpoint
  app.post("/api/ai-detector", requireUser, async (req: Request, res: Response) => {
    const started = Date.now();
    const text = req.body?.text;
    try {
      if (typeof text !== "string" || text.trim().split(/\s+/).length < 15) {
        return res.status(400).json({
          error: "Please enter at least 15 words for a reliable stylistic AI analysis.",
        });
      }
      if (!enforceToolGuard("detector", text, res)) return;

      const ai = getAiClient();
      const { response, modelUsed, latencyMs } = await generateWithRetry(ai, {
        contents: `Analyze this text for stylistic markers of AI generation vs human authorship:\n"""\n${text.trim()}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are a forensic linguistic stylometry analyst.
Evaluate the text objectively for syntactic uniformity, predictable transitional phrases (e.g., "Furthermore", "In conclusion", "It is crucial to note"), sentence-length burstiness, and personal specificity.
Split the input text sentence-by-sentence (preserving every sentence verbatim) and classify each sentence's AI-like predictability as "high", "medium", or "low" with a brief linguistic observation.
Compute an overall "aiProbability" integer (0 to 100) and a clear "verdict" ("Human-written", "Mixed / AI-refined", or "Likely AI-generated") plus a concise 2-sentence "summary".`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["aiProbability", "verdict", "summary", "sentences"],
            properties: {
              aiProbability: { type: Type.INTEGER },
              verdict: { type: Type.STRING },
              summary: { type: Type.STRING },
              sentences: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ["text", "likelihood", "reason"],
                  properties: {
                    text: { type: Type.STRING },
                    likelihood: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        aiProbability: 0,
        verdict: "Human-written",
        summary: "",
        sentences: [] as Array<{ text: string; likelihood: string; reason: string }>,
      });

      const aiProb = Math.max(0, Math.min(100, Number(parsed.aiProbability) || 0));
      recordToolActivity({
        tool: "detector",
        detail: `${aiProb}% AI likelihood`,
        words: countInputWords(text),
        model: modelUsed,
        latencyMs,
        status: "ok",
      });

      return res.json({
        aiProbability: aiProb,
        verdict: parsed.verdict || "Mixed / AI-refined",
        summary: parsed.summary || "",
        sentences: parsed.sentences || [],
      });
    } catch (error) {
      recordToolActivity({
        tool: "detector",
        detail: "Scan failed",
        words: typeof text === "string" ? countInputWords(text) : 0,
        model: PRIMARY_MODEL,
        latencyMs: Date.now() - started,
        status: "error",
      });
      return handleApiError(res, error, "ai-detector");
    }
  });

  // 7. AI Humanizer Endpoint
  app.post("/api/humanize", requireUser, async (req: Request, res: Response) => {
    const started = Date.now();
    const text = req.body?.text;
    const tone = req.body?.tone || "Natural";
    try {
      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Please enter text to humanize." });
      }
      if (!enforceToolGuard("humanizer", text, res)) return;

      const ai = getAiClient();
      const { response, modelUsed, latencyMs } = await generateWithRetry(ai, {
        contents: `Target Humanization Style: ${tone}\n\nText:\n"""\n${text.trim()}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are an expert human editor who removes stiff, repetitive, formulaic AI phrasing and rewrites it with varied sentence rhythm, natural transitions, active voice, and authentic human cadence (${tone} style) while keeping 100% of the factual meaning intact.
Return JSON with:
- "humanizedText": the naturally rewritten text preserving paragraph breaks.
- "improvements": 3-4 concise bullet observations explaining what robotic patterns were improved.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["humanizedText", "improvements"],
            properties: {
              humanizedText: { type: Type.STRING },
              improvements: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        humanizedText: "",
        improvements: [] as string[],
      });

      recordToolActivity({
        tool: "humanizer",
        detail: `${tone} voice`,
        words: countInputWords(text),
        model: modelUsed,
        latencyMs,
        status: "ok",
      });

      return res.json(parsed);
    } catch (error) {
      recordToolActivity({
        tool: "humanizer",
        detail: `${tone} failed`,
        words: typeof text === "string" ? countInputWords(text) : 0,
        model: PRIMARY_MODEL,
        latencyMs: Date.now() - started,
        status: "error",
      });
      return handleApiError(res, error, "humanize");
    }
  });

  // 8. Translator Endpoint
  app.post("/api/translate", requireUser, async (req: Request, res: Response) => {
    const started = Date.now();
    const text = req.body?.text;
    const sourceLang = req.body?.sourceLang || "Auto-detect";
    const targetLang = req.body?.targetLang || "Spanish";
    const tone = req.body?.tone || "Standard";
    try {
      if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Please enter text to translate." });
      }
      if (!enforceToolGuard("translator", text, res)) return;

      const ai = getAiClient();
      const { response, modelUsed, latencyMs } = await generateWithRetry(ai, {
        contents: `Source Language: ${sourceLang}\nTarget Language: ${targetLang}\nTone: ${tone}\n\nText:\n"""\n${text.trim()}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "Translate the provided text accurately into the target language while preserving formatting, paragraph structure, idioms, and requested tone. Identify the source language cleanly.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["translatedText", "detectedSourceLang"],
            properties: {
              translatedText: { type: Type.STRING },
              detectedSourceLang: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        translatedText: "",
        detectedSourceLang: sourceLang,
      });

      recordToolActivity({
        tool: "translator",
        detail: `${parsed.detectedSourceLang || sourceLang} → ${targetLang}`,
        words: countInputWords(text),
        model: modelUsed,
        latencyMs,
        status: "ok",
      });

      return res.json(parsed);
    } catch (error) {
      recordToolActivity({
        tool: "translator",
        detail: `→ ${targetLang} failed`,
        words: typeof text === "string" ? countInputWords(text) : 0,
        model: PRIMARY_MODEL,
        latencyMs: Date.now() - started,
        status: "error",
      });
      return handleApiError(res, error, "translate");
    }
  });

  // 9. Citation Generator Endpoint
  app.post("/api/citation", requireUser, async (req: Request, res: Response) => {
    const started = Date.now();
    const { query, style = "APA 7th", sourceType = "Website", fields } = req.body ?? {};
    try {
      if (!enforceToolGuard("citation", undefined, res)) return;

      const ai = getAiClient();
      const prompt = query
        ? `Extract/infer accurate bibliographic metadata from this source reference, URL, DOI, or title: "${query}" (Source Type: ${sourceType}), and format it strictly in ${style} style.`
        : `Format this ${sourceType} source strictly in ${style} citation style using these details: ${JSON.stringify(fields ?? {})}`;

      const { response, modelUsed, latencyMs } = await generateWithRetry(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are an academic librarian and citation formatter specializing in ${style} style.
Return JSON with:
- "fullCitation": complete formatted bibliography entry according to ${style}.
- "inTextCitation": corresponding parenthetical in-text citation.
- "extractedFields": object containing clean fields (title, authors, year, publisher, url) so the user can edit them.`,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: ["fullCitation", "inTextCitation", "extractedFields"],
            properties: {
              fullCitation: { type: Type.STRING },
              inTextCitation: { type: Type.STRING },
              extractedFields: {
                type: Type.OBJECT,
                required: ["title", "authors", "year", "publisher", "url"],
                properties: {
                  title: { type: Type.STRING },
                  authors: { type: Type.STRING },
                  year: { type: Type.STRING },
                  publisher: { type: Type.STRING },
                  url: { type: Type.STRING },
                },
              },
            },
          },
        },
      });

      const parsed = safeJsonParse(response.text, {
        fullCitation: "",
        inTextCitation: "",
        extractedFields: {
          title: "",
          authors: "",
          year: "",
          publisher: "",
          url: "",
        },
      });

      recordToolActivity({
        tool: "citation",
        detail: `${style} · ${sourceType}`,
        words: 1,
        model: modelUsed,
        latencyMs,
        status: "ok",
      });

      return res.json(parsed);
    } catch (error) {
      recordToolActivity({
        tool: "citation",
        detail: `${style} failed`,
        words: 0,
        model: PRIMARY_MODEL,
        latencyMs: Date.now() - started,
        status: "error",
      });
      return handleApiError(res, error, "citation");
    }
  });

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`QuillBot server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
