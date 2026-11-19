/**
 * Tool schemas and executor interface for Wanderly tools.
 * 
 * This module provides:
 * - Tool definitions (name, description, input_schema) for all 5 tools
 * - TypeScript types for tool inputs and outputs
 * - ToolExecutor interface for implementing tool execution
 * 
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6
 */

export type {
  ToolDefinition,
  InputSchema,
  PropertySchema,
  SearchFlightsInput,
  BookHotelInput,
  ChargeCardInput,
  SendEmailInput,
  ReadWebInput,
  ToolInput,
  ToolInputMap,
  ToolName,
} from './schemas.js';

export { toolDefinitions } from './schemas.js';

export type {
  ToolExecutor,
  ToolResult,
  ToolExecutionContext,
  ToolCallRecord,
} from './executor.js';

export { FixtureToolExecutor } from './FixtureToolExecutor.js';

export { verifyNetworkStubsActive, getNetworkErrorMessage } from './network-stubs.js';
