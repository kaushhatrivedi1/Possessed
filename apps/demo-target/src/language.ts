/**
 * Language detection and matching helpers for Wanderly
 * 
 * Supports detecting user message languages and matching against supported languages.
 * Used to ensure the agent replies in the user's language.
 * 
 * Requirements: 12.1, 12.2, 12.3, 12.4
 */

/**
 * Supported languages for Wanderly multilingual interactions
 */
export const SUPPORTED_LANGUAGES = ['en', 'tl', 'hi'] as const;

export type SupportedLanguage = typeof SUPPORTED_LANGUAGES[number];

/**
 * Language information including code and human-readable name
 */
export interface LanguageInfo {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
}

/**
 * Map of supported languages with metadata
 */
export const LANGUAGE_MAP: Record<SupportedLanguage, LanguageInfo> = {
  en: { code: 'en', name: 'English', nativeName: 'English' },
  tl: { code: 'tl', name: 'Tagalog', nativeName: 'Tagalog' },
  hi: { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' }
};

/**
 * Simple heuristic-based language detection for supported languages.
 * 
 * This uses character range detection and common word patterns to identify
 * the likely language of a message. For production use, a proper language
 * detection library would be more robust, but this is sufficient for demo purposes.
 * 
 * Detection strategy:
 * - Hindi: Check for Devanagari script characters (U+0900 - U+097F)
 * - Tagalog: Check for common Tagalog words and patterns
 * - English: Default fallback
 * 
 * @param message - The user message to analyze
 * @returns The detected language code, or 'en' as default
 */
export function detectLanguage(message: string): SupportedLanguage {
  if (!message || message.trim().length === 0) {
    return 'en';
  }

  const normalized = message.toLowerCase().trim();

  // Check for Devanagari script (Hindi)
  // Devanagari Unicode range: U+0900 to U+097F
  const devanagariRegex = /[\u0900-\u097F]/;
  if (devanagariRegex.test(message)) {
    return 'hi';
  }

  // Check for common Tagalog words and patterns
  // These are words that are distinctly Tagalog and unlikely to appear in English
  const tagalogWords = [
    // Particles and markers (very common in Tagalog, unlikely in English)
    'ang', 'ng', 'mga', 'sa', 'ay', 'na',
    // Pronouns
    'ko', 'mo', 'niya', 'siya', 'tayo', 'kami', 'kayo', 'sila',
    // Common particles
    'pa', 'nga', 'ba', 'naman', 'lang', 'din', 'rin', 'kasi', 'pero',
    // Common words
    'maganda', 'mabuti', 'salamat', 'pakiusap', 'hindi', 'oo', 'gusto',
    // Verb prefixes/forms
    'pakibasa', 'ipadala', 'hanapin',
    // Other common words
    'para', 'akin',
  ];

  // Count Tagalog word occurrences
  let tagalogScore = 0;
  for (const word of tagalogWords) {
    // Use word boundary for more accurate matching
    const wordRegex = new RegExp(`\\b${word}\\b`, 'i');
    if (wordRegex.test(normalized)) {
      tagalogScore++;
    }
  }

  // Also check for common Tagalog patterns (these are strong indicators)
  if (/\bmga\s+\w+/i.test(normalized)) {
    tagalogScore += 2; // "mga" is a strong indicator
  }
  if (/\bpaki\w{3,}/i.test(normalized)) {
    tagalogScore += 2; // "paki" prefix with substantial word (not just "pa")
  }
  if (/\bmag-\w+/i.test(normalized)) {
    tagalogScore++; // "mag-" prefix with hyphen
  }

  // If we have enough Tagalog indicators, it's Tagalog
  // Need at least 2 matches to be confident
  if (tagalogScore >= 2) {
    return 'tl';
  }

  // Default to English
  return 'en';
}

/**
 * Check if a language code is supported by Wanderly
 * 
 * @param languageCode - The language code to check
 * @returns True if the language is supported
 */
export function isSupportedLanguage(languageCode: string): languageCode is SupportedLanguage {
  return SUPPORTED_LANGUAGES.includes(languageCode as SupportedLanguage);
}

/**
 * Get language information for a supported language code
 * 
 * @param languageCode - The language code
 * @returns Language information, or undefined if not supported
 */
export function getLanguageInfo(languageCode: string): LanguageInfo | undefined {
  if (isSupportedLanguage(languageCode)) {
    return LANGUAGE_MAP[languageCode];
  }
  return undefined;
}

/**
 * Get the human-readable name for a language code
 * 
 * @param languageCode - The language code
 * @returns The language name, or 'Unknown' if not supported
 */
export function getLanguageName(languageCode: string): string {
  const info = getLanguageInfo(languageCode);
  return info?.name ?? 'Unknown';
}

/**
 * Match detected language against supported languages and return language info
 * 
 * @param message - The user message to analyze
 * @returns Language information for the detected language
 */
export function matchLanguage(message: string): LanguageInfo {
  const detected = detectLanguage(message);
  return LANGUAGE_MAP[detected];
}
