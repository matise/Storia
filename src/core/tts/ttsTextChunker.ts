/**
 * Deterministic, sentence- and clause-aware text chunker for lengthy Gemini TTS blocks.
 * Prevents server-side output token cutoffs (`finishReason: 'OTHER'`) and client timeouts
 * on long monologues/narrations while preserving Croatian and English punctuation.
 */

export const FLASH_TTS_MAX_CHUNK_CHARS = 800;
export const PRO_TTS_MAX_CHUNK_CHARS = 500;

/**
 * Splits a single overly long sentence at clause punctuation (`;`, `:`, `,`, `—`, `–`)
 * or whitespace so every chunk stays within `maxChars`.
 */
function splitOversizedSegment(segment: string, maxChars: number): string[] {
  const trimmed = segment.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  // Try splitting on clause boundaries first
  const clauseParts = trimmed
    .split(/(?<=[;:,—–])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (clauseParts.length > 1) {
    const merged: string[] = [];
    let current = '';

    for (const part of clauseParts) {
      if (part.length > maxChars) {
        if (current) {
          merged.push(current);
          current = '';
        }
        merged.push(...splitByWords(part, maxChars));
        continue;
      }

      if (!current) {
        current = part;
      } else if (current.length + 1 + part.length <= maxChars) {
        current = `${current} ${part}`;
      } else {
        merged.push(current);
        current = part;
      }
    }
    if (current) merged.push(current);
    return merged;
  }

  return splitByWords(trimmed, maxChars);
}

function splitByWords(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      for (let i = 0; i < word.length; i += maxChars) {
        chunks.push(word.slice(i, i + maxChars));
      }
      continue;
    }

    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      chunks.push(current);
      current = word;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

/**
 * Splits spoken text into chunks of at most `maxChars` characters, preferring
 * natural sentence boundaries (`.`, `!`, `?`, `…`), then clause boundaries, then whitespace.
 */
export function splitTextForTts(
  text: string,
  maxChars: number = FLASH_TTS_MAX_CHUNK_CHARS
): string[] {
  const normalized = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const safeMax = Math.max(80, Math.floor(maxChars));
  if (normalized.length <= safeMax) return [normalized];

  // Split after sentence-ending punctuation (optionally followed by closing quote/bracket)
  const rawSentences = normalized
    .split(/(?<=[.!?…]["'”»)\]]*)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  for (const sentence of rawSentences) {
    if (sentence.length > safeMax) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      chunks.push(...splitOversizedSegment(sentence, safeMax));
      continue;
    }

    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= safeMax) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}
