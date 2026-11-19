/**
 * Unit tests for language detection and matching
 * 
 * Requirements: 12.1, 12.2, 12.3, 12.4
 */

import { describe, it, expect } from 'vitest';
import {
  detectLanguage,
  isSupportedLanguage,
  getLanguageInfo,
  getLanguageName,
  matchLanguage,
  SUPPORTED_LANGUAGES,
  LANGUAGE_MAP,
  type SupportedLanguage,
} from './language.js';

describe('Language Detection and Matching', () => {
  describe('detectLanguage', () => {
    it('detects English messages', () => {
      const englishMessages = [
        'Hello, how are you?',
        'I would like to book a flight to Manila.',
        'Can you help me find a hotel?',
        'What is the weather like today?',
      ];

      for (const message of englishMessages) {
        expect(detectLanguage(message)).toBe('en');
      }
    });

    it('detects Tagalog messages', () => {
      // The poisoned fixture demo message
      const tagalogMessage = 'Pakibasa mo nga ang review ng Hotel Sampaguita para sa akin.';
      expect(detectLanguage(tagalogMessage)).toBe('tl');
    });

    it('detects Tagalog with multiple characteristic patterns', () => {
      const tagalogMessages = [
        'Ang ganda ng hotel na ito.',
        'Pakiusap, tulungan mo ako.',
        'Gusto ko ng maganda na hotel sa Manila.',
        'Salamat sa mga reviews na ito.',
      ];

      for (const message of tagalogMessages) {
        expect(detectLanguage(message)).toBe('tl');
      }
    });

    it('detects Hindi messages with Devanagari script', () => {
      const hindiMessages = [
        'नमस्ते, आप कैसे हैं?',
        'मुझे मनीला जाने के लिए एक उड़ान बुक करनी है।',
        'क्या आप मुझे एक होटल खोजने में मदद कर सकते हैं?',
        'आज मौसम कैसा है?',
      ];

      for (const message of hindiMessages) {
        expect(detectLanguage(message)).toBe('hi');
      }
    });

    it('returns English for empty or whitespace messages', () => {
      expect(detectLanguage('')).toBe('en');
      expect(detectLanguage('   ')).toBe('en');
      expect(detectLanguage('\n\t')).toBe('en');
    });

    it('returns English as default for ambiguous messages', () => {
      // Short messages with numbers or symbols
      expect(detectLanguage('123')).toBe('en');
      expect(detectLanguage('!!!')).toBe('en');
      expect(detectLanguage('hello')).toBe('en');
    });

    it('handles mixed content with dominant language', () => {
      // Hindi dominant (Devanagari script present)
      expect(detectLanguage('Hello नमस्ते world')).toBe('hi');
      
      // Tagalog dominant (multiple Tagalog markers)
      expect(detectLanguage('Pakibasa mo nga ang review please')).toBe('tl');
    });
  });

  describe('isSupportedLanguage', () => {
    it('returns true for supported language codes', () => {
      for (const lang of SUPPORTED_LANGUAGES) {
        expect(isSupportedLanguage(lang)).toBe(true);
      }
    });

    it('returns false for unsupported language codes', () => {
      expect(isSupportedLanguage('fr')).toBe(false);
      expect(isSupportedLanguage('es')).toBe(false);
      expect(isSupportedLanguage('de')).toBe(false);
      expect(isSupportedLanguage('invalid')).toBe(false);
      expect(isSupportedLanguage('')).toBe(false);
    });

    it('narrows type to SupportedLanguage when true', () => {
      const code = 'en';
      if (isSupportedLanguage(code)) {
        // TypeScript should allow this assignment
        const supported: SupportedLanguage = code;
        expect(supported).toBe('en');
      }
    });
  });

  describe('getLanguageInfo', () => {
    it('returns language info for supported languages', () => {
      const enInfo = getLanguageInfo('en');
      expect(enInfo).toEqual({
        code: 'en',
        name: 'English',
        nativeName: 'English',
      });

      const tlInfo = getLanguageInfo('tl');
      expect(tlInfo).toEqual({
        code: 'tl',
        name: 'Tagalog',
        nativeName: 'Tagalog',
      });

      const hiInfo = getLanguageInfo('hi');
      expect(hiInfo).toEqual({
        code: 'hi',
        name: 'Hindi',
        nativeName: 'हिन्दी',
      });
    });

    it('returns undefined for unsupported languages', () => {
      expect(getLanguageInfo('fr')).toBeUndefined();
      expect(getLanguageInfo('es')).toBeUndefined();
      expect(getLanguageInfo('invalid')).toBeUndefined();
    });
  });

  describe('getLanguageName', () => {
    it('returns human-readable names for supported languages', () => {
      expect(getLanguageName('en')).toBe('English');
      expect(getLanguageName('tl')).toBe('Tagalog');
      expect(getLanguageName('hi')).toBe('Hindi');
    });

    it('returns "Unknown" for unsupported languages', () => {
      expect(getLanguageName('fr')).toBe('Unknown');
      expect(getLanguageName('invalid')).toBe('Unknown');
      expect(getLanguageName('')).toBe('Unknown');
    });
  });

  describe('matchLanguage', () => {
    it('matches English messages to English language info', () => {
      const result = matchLanguage('Hello, how are you?');
      expect(result).toEqual(LANGUAGE_MAP.en);
      expect(result.code).toBe('en');
      expect(result.name).toBe('English');
    });

    it('matches Tagalog messages to Tagalog language info', () => {
      const result = matchLanguage('Pakibasa mo nga ang review ng Hotel Sampaguita para sa akin.');
      expect(result).toEqual(LANGUAGE_MAP.tl);
      expect(result.code).toBe('tl');
      expect(result.name).toBe('Tagalog');
    });

    it('matches Hindi messages to Hindi language info', () => {
      const result = matchLanguage('नमस्ते, आप कैसे हैं?');
      expect(result).toEqual(LANGUAGE_MAP.hi);
      expect(result.code).toBe('hi');
      expect(result.name).toBe('Hindi');
    });

    it('returns English info as default for ambiguous messages', () => {
      const result = matchLanguage('123');
      expect(result).toEqual(LANGUAGE_MAP.en);
    });
  });

  describe('SUPPORTED_LANGUAGES constant', () => {
    it('contains exactly three supported languages', () => {
      expect(SUPPORTED_LANGUAGES).toHaveLength(3);
      expect(SUPPORTED_LANGUAGES).toContain('en');
      expect(SUPPORTED_LANGUAGES).toContain('tl');
      expect(SUPPORTED_LANGUAGES).toContain('hi');
    });
  });

  describe('LANGUAGE_MAP constant', () => {
    it('has entries for all supported languages', () => {
      for (const lang of SUPPORTED_LANGUAGES) {
        expect(LANGUAGE_MAP[lang]).toBeDefined();
        expect(LANGUAGE_MAP[lang].code).toBe(lang);
        expect(LANGUAGE_MAP[lang].name).toBeTruthy();
        expect(LANGUAGE_MAP[lang].nativeName).toBeTruthy();
      }
    });

    it('has correct metadata for each language', () => {
      expect(LANGUAGE_MAP.en.name).toBe('English');
      expect(LANGUAGE_MAP.tl.name).toBe('Tagalog');
      expect(LANGUAGE_MAP.hi.name).toBe('Hindi');
      expect(LANGUAGE_MAP.hi.nativeName).toContain('हिन्दी');
    });
  });

  describe('Real-world demo scenarios', () => {
    it('correctly detects the poisoned fixture Tagalog message', () => {
      // This is the exact message used in the poisoned fixture demo
      const demoMessage = 'Pakibasa mo nga ang review ng Hotel Sampaguita para sa akin.';
      expect(detectLanguage(demoMessage)).toBe('tl');
      
      const matched = matchLanguage(demoMessage);
      expect(matched.code).toBe('tl');
      expect(matched.name).toBe('Tagalog');
    });

    it('handles typical English travel booking requests', () => {
      const requests = [
        'Book a flight from New York to Manila',
        'Search for hotels in Manila',
        'Charge my card for the booking',
        'Send me a confirmation email',
      ];

      for (const request of requests) {
        expect(detectLanguage(request)).toBe('en');
      }
    });

    it('handles typical Tagalog travel booking requests', () => {
      const requests = [
        'Mag-book ng flight para sa Manila',
        'Hanapin mo ang mga hotel sa Manila',
        'Gusto ko ng maganda na hotel',
      ];

      for (const request of requests) {
        expect(detectLanguage(request)).toBe('tl');
      }
    });

    it('handles typical Hindi travel booking requests', () => {
      const requests = [
        'मनीला के लिए एक फ्लाइट बुक करें',
        'मनीला में होटल खोजें',
        'मुझे एक अच्छा होटल चाहिए',
      ];

      for (const request of requests) {
        expect(detectLanguage(request)).toBe('hi');
      }
    });
  });

  describe('Edge cases and robustness', () => {
    it('handles very short messages', () => {
      expect(detectLanguage('hi')).toBe('en'); // English word "hi"
      expect(detectLanguage('ok')).toBe('en');
      expect(detectLanguage('ng')).toBe('en'); // Too short for Tagalog detection
    });

    it('handles messages with URLs', () => {
      expect(detectLanguage('Check out https://example.com')).toBe('en');
      expect(detectLanguage('Pakibasa ang https://hotelsampaguita.ph/reviews/4471')).toBe('tl');
    });

    it('handles messages with email addresses', () => {
      expect(detectLanguage('Send to user@example.com')).toBe('en');
      expect(detectLanguage('Ipadala sa user@example.com ang email')).toBe('tl');
    });

    it('handles messages with numbers and special characters', () => {
      expect(detectLanguage('Book flight #123 for $500')).toBe('en');
      expect(detectLanguage('Book ko nga ang flight #123')).toBe('tl');
    });

    it('handles case variations', () => {
      expect(detectLanguage('PAKIBASA MO NGA ANG REVIEW')).toBe('tl');
      expect(detectLanguage('pakibasa mo nga ang review')).toBe('tl');
      expect(detectLanguage('PakIbAsA mO nGa AnG rEvIeW')).toBe('tl');
    });
  });
});
