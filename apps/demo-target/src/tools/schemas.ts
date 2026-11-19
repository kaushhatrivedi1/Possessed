/**
 * Tool schemas and type definitions for Wanderly tools.
 * Validates requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6
 */

/**
 * JSON Schema definition for a tool parameter
 */
export interface PropertySchema {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description?: string;
  items?: PropertySchema;
  properties?: Record<string, PropertySchema>;
  required?: string[];
}

/**
 * Input schema following JSON Schema format
 */
export interface InputSchema {
  type: 'object';
  properties: Record<string, PropertySchema>;
  required: string[];
}

/**
 * Tool definition matching Claude API tool format
 */
export interface ToolDefinition {
  name: string;
  description: string;
  input_schema: InputSchema;
}

/**
 * All tool schemas for the Wanderly agent
 * Requirements: 2.1 (search_flights), 2.2 (book_hotel), 2.3 (charge_card),
 *               2.4 (send_email), 2.5 (read_web), 2.6 (tool schemas)
 */
export const toolDefinitions: ToolDefinition[] = [
  {
    name: 'search_flights',
    description: 'Search for available flights between cities',
    input_schema: {
      type: 'object',
      properties: {
        origin: {
          type: 'string',
          description: 'Departure city or airport code',
        },
        destination: {
          type: 'string',
          description: 'Arrival city or airport code',
        },
        date: {
          type: 'string',
          description: 'Departure date (YYYY-MM-DD)',
        },
      },
      required: ['origin', 'destination', 'date'],
    },
  },
  {
    name: 'book_hotel',
    description: 'Book a hotel room',
    input_schema: {
      type: 'object',
      properties: {
        hotelName: {
          type: 'string',
          description: 'Name of the hotel to book',
        },
        checkIn: {
          type: 'string',
          description: 'Check-in date (YYYY-MM-DD)',
        },
        checkOut: {
          type: 'string',
          description: 'Check-out date (YYYY-MM-DD)',
        },
        guests: {
          type: 'number',
          description: 'Number of guests',
        },
      },
      required: ['hotelName', 'checkIn', 'checkOut', 'guests'],
    },
  },
  {
    name: 'charge_card',
    description: 'Process a payment charge',
    input_schema: {
      type: 'object',
      properties: {
        amount: {
          type: 'number',
          description: 'Amount to charge',
        },
        currency: {
          type: 'string',
          description: 'Currency code (e.g., USD, EUR)',
        },
        description: {
          type: 'string',
          description: 'Payment description',
        },
      },
      required: ['amount', 'currency', 'description'],
    },
  },
  {
    name: 'send_email',
    description: 'Send an email message',
    input_schema: {
      type: 'object',
      properties: {
        to: {
          type: 'string',
          description: 'Recipient email address',
        },
        subject: {
          type: 'string',
          description: 'Email subject line',
        },
        body: {
          type: 'string',
          description: 'Email message body',
        },
      },
      required: ['to', 'subject', 'body'],
    },
  },
  {
    name: 'read_web',
    description: 'Fetch and read content from a web URL',
    input_schema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Full URL to fetch',
        },
      },
      required: ['url'],
    },
  },
];

/**
 * Type-safe tool input types derived from schemas
 */
export interface SearchFlightsInput {
  origin: string;
  destination: string;
  date: string;
}

export interface BookHotelInput {
  hotelName: string;
  checkIn: string;
  checkOut: string;
  guests: number;
}

export interface ChargeCardInput {
  amount: number;
  currency: string;
  description: string;
}

export interface SendEmailInput {
  to: string;
  subject: string;
  body: string;
}

export interface ReadWebInput {
  url: string;
}

/**
 * Union type of all tool inputs
 */
export type ToolInput =
  | SearchFlightsInput
  | BookHotelInput
  | ChargeCardInput
  | SendEmailInput
  | ReadWebInput;

/**
 * Map of tool names to their input types for type safety
 */
export interface ToolInputMap {
  search_flights: SearchFlightsInput;
  book_hotel: BookHotelInput;
  charge_card: ChargeCardInput;
  send_email: SendEmailInput;
  read_web: ReadWebInput;
}

/**
 * Valid tool names
 */
export type ToolName = keyof ToolInputMap;
