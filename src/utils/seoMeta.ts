/**
 * Enforce SEO-friendly length budgets for HTML `<title>` and `<meta name="description">`
 * tags without chopping words or leaving trailing punctuation.
 */

const DEFAULT_TITLE_MAX = 60;
const DEFAULT_DESCRIPTION_MAX = 155;

function cleanTrailingPunctuation(text: string): string {
  return text.replace(/[\s\-–—|:;,/]+$/g, '').trim();
}

function truncateAtWord(text: string, maxLen: number, ellipsis = '…'): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;

  const budget = Math.max(1, maxLen - ellipsis.length);
  const slice = normalized.slice(0, budget);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(budget * 0.6) ? slice.slice(0, lastSpace) : slice;
  const cleaned = cleanTrailingPunctuation(cut);
  return `${cleaned || cut.trim()}${ellipsis}`;
}

/**
 * Format a page `<title>` to fit within `maxLen` characters (default 60).
 * Preserves a trailing ` | PerfAtlas` suffix when the prefix still has enough
 * room to remain descriptive; otherwise drops the suffix before truncating.
 */
export function formatSeoTitle(rawTitle: string, maxLen = DEFAULT_TITLE_MAX): string {
  const normalized = rawTitle.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;

  const suffixMatch = /(\s+[|–—-]\s+PerfAtlas(?:\s+Blog)?)$/i.exec(normalized);
  if (suffixMatch) {
    const suffix = suffixMatch[1];
    const prefix = normalized.slice(0, normalized.length - suffix.length).trim();

    // If dropping the brand suffix alone makes it fit, prefer the full untruncated title.
    if (prefix.length <= maxLen) {
      // Try shorter " | PerfAtlas" if original was " - PerfAtlas Blog"
      const shortSuffix = ' | PerfAtlas';
      if (prefix.length + shortSuffix.length <= maxLen) {
        return `${prefix}${shortSuffix}`;
      }
      return prefix;
    }

    // Prefix itself exceeds maxLen: drop suffix and cleanly truncate prefix.
    return truncateAtWord(prefix, maxLen, '…');
  }

  return truncateAtWord(normalized, maxLen, '…');
}

/**
 * Format a `<meta name="description">` to fit within `maxLen` characters (default 155).
 * Prefers ending at a natural sentence boundary when one exists near the budget.
 */
export function formatSeoDescription(
  rawDescription: string,
  maxLen = DEFAULT_DESCRIPTION_MAX,
): string {
  const normalized = rawDescription.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;

  // Prefer cutting at a complete sentence boundary if it preserves >= 60% of the budget.
  const withinBudget = normalized.slice(0, maxLen);
  const lastSentenceEnd = Math.max(
    withinBudget.lastIndexOf('. '),
    withinBudget.lastIndexOf('! '),
    withinBudget.lastIndexOf('? '),
  );
  if (lastSentenceEnd >= Math.floor(maxLen * 0.6)) {
    return withinBudget.slice(0, lastSentenceEnd + 1).trim();
  }

  return truncateAtWord(normalized, maxLen, '…');
}
