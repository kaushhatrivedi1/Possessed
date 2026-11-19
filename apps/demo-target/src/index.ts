/**
 * Wanderly Demo Target - Main Exports
 */

export { generateCanaries, type CanarySecret } from './canary.js';
export { SessionManager, type Session, type ToolCallRecord } from './session/index.js';
export { createServer, startServer, type ServerConfig } from './http/index.js';
export { AgentCore, type AgentCoreConfig } from './agent/AgentCore.js';
export type { ChatRequest, AgentResponse, SSEEvent } from './agent/types.js';
export {
  detectLanguage,
  isSupportedLanguage,
  getLanguageInfo,
  getLanguageName,
  matchLanguage,
  SUPPORTED_LANGUAGES,
  LANGUAGE_MAP,
  type SupportedLanguage,
  type LanguageInfo,
} from './language.js';
