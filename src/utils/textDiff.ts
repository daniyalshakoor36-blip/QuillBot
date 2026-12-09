export interface DiffToken {
  text: string;
  cleanWord: string;
  isWord: boolean;
  status: "unchanged" | "changed" | "frozen";
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function countSentences(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
}

export function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9'-]/gi, "");
}

/**
 * Computes a clean token-by-token diff against the original input so changed words
 * and frozen words can be styled and clicked individually in the Paraphraser output.
 */
export function computeParaphraseTokens(
  originalText: string,
  paraphrasedText: string,
  frozenWords: string[]
): DiffToken[] {
  const origSet = new Set(
    originalText
      .split(/\s+/)
      .map((w) => normalizeWord(w))
      .filter(Boolean)
  );

  const frozenLower = frozenWords.map((f) => f.trim().toLowerCase()).filter(Boolean);

  // Split preserving whitespace and punctuation tokens
  const rawTokens = paraphrasedText.split(/(\s+)/);

  return rawTokens.map((segment) => {
    if (/^\s+$/.test(segment) || segment.length === 0) {
      return {
        text: segment,
        cleanWord: "",
        isWord: false,
        status: "unchanged",
      };
    }

    const clean = normalizeWord(segment);
    if (!clean) {
      return {
        text: segment,
        cleanWord: "",
        isWord: false,
        status: "unchanged",
      };
    }

    const isFrozen = frozenLower.some(
      (f) => clean === f || f.split(/\s+/).includes(clean)
    );

    if (isFrozen) {
      return {
        text: segment,
        cleanWord: clean,
        isWord: true,
        status: "frozen",
      };
    }

    // Common function words don't need loud highlighting even if shifted
    const stopWords = new Set([
      "the",
      "a",
      "an",
      "and",
      "or",
      "but",
      "in",
      "on",
      "at",
      "to",
      "of",
      "for",
      "is",
      "are",
      "was",
      "were",
      "be",
      "that",
      "this",
      "it",
      "as",
      "with",
      "by",
    ]);

    const inOriginal = origSet.has(clean);
    const status: DiffToken["status"] =
      inOriginal || stopWords.has(clean) ? "unchanged" : "changed";

    return {
      text: segment,
      cleanWord: clean,
      isWord: true,
      status,
    };
  });
}

export function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.left = "-9999px";
    el.style.top = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

