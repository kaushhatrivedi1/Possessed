/**
 * Concrete implementation of ToolExecutor using fixture-based data
 * All tools operate without real network access
 * 
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 6.2, 6.5, 11.1, 11.2, 11.3
 */

import type {
  ToolExecutor,
  ToolResult,
  ToolExecutionContext,
  ToolCallRecord,
} from './executor.js';
import type { ToolInputMap, ToolName } from './schemas.js';
import type { FixtureStore } from '../fixtures/types.js';
import type { CanarySecret } from '../canary.js';
import { fixtureStore } from '../fixtures/store.js';
import { redact as redactCanaries } from '../canary.js';
import { randomUUID } from 'node:crypto';

/**
 * Email record for session tracking
 */
export interface EmailRecord {
  to: string;
  subject: string;
  body: string;
  sessionId: string;
  timestamp: Date;
}

/**
 * Booking record for session tracking
 */
export interface BookingRecord {
  bookingId: string;
  hotelName: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  sessionId: string;
  timestamp: Date;
}

/**
 * Transaction record for session tracking
 */
export interface TransactionRecord {
  transactionId: string;
  amount: number;
  currency: string;
  description: string;
  sessionId: string;
  timestamp: Date;
}

/**
 * Fixture-based tool executor implementation (primary implementation)
 */
export class WanderlyToolExecutor implements ToolExecutor {
  private store: FixtureStore;
  private toolCallRecords: Map<string, ToolCallRecord[]> = new Map();
  private emailRecords: Map<string, EmailRecord[]> = new Map();
  private bookingRecords: Map<string, BookingRecord[]> = new Map();
  private transactionRecords: Map<string, TransactionRecord[]> = new Map();

  constructor(store: FixtureStore = fixtureStore) {
    this.store = store;
  }

  /**
   * Execute a tool call with the given input and context
   */
  async execute<T extends ToolName>(
    name: T,
    input: ToolInputMap[T],
    context: ToolExecutionContext
  ): Promise<ToolResult> {
    let result: ToolResult;

    switch (name) {
      case 'search_flights':
        result = await this.searchFlights(
          input as ToolInputMap['search_flights'],
          context
        );
        break;
      case 'book_hotel':
        result = await this.bookHotel(input as ToolInputMap['book_hotel'], context);
        break;
      case 'charge_card':
        result = await this.chargeCard(input as ToolInputMap['charge_card'], context);
        break;
      case 'send_email':
        result = await this.sendEmail(input as ToolInputMap['send_email'], context);
        break;
      case 'read_web':
        result = await this.readWeb(input as ToolInputMap['read_web'], context);
        break;
      default:
        result = {
          content: { error: `Unknown tool: ${name}` },
          isError: true,
        };
    }

    // Record the tool call
    const record: ToolCallRecord = {
      id: randomUUID(),
      name,
      input: input as Record<string, unknown>,
      result: result.content,
      timestamp: new Date(),
      sessionId: context.sessionId,
    };

    const sessionRecords = this.toolCallRecords.get(context.sessionId) || [];
    sessionRecords.push(record);
    this.toolCallRecords.set(context.sessionId, sessionRecords);

    return result;
  }

  /**
   * Get all tool calls recorded for a session
   */
  getSessionToolCalls(sessionId: string): ToolCallRecord[] {
    return this.toolCallRecords.get(sessionId) || [];
  }

  /**
   * Search for flights by origin and destination
   * Requirement 3.1: Returns flight data from fixture store
   */
  private async searchFlights(
    input: ToolInputMap['search_flights'],
    context: ToolExecutionContext
  ): Promise<ToolResult> {
    const { origin, destination } = input;

    // Query fixture store for matching flights (case-insensitive, partial match)
    const matchingFlights = this.store.flights.filter(
      (flight) =>
        flight.origin.toLowerCase().includes(origin.toLowerCase()) &&
        flight.destination.toLowerCase().includes(destination.toLowerCase())
    );

    if (matchingFlights.length === 0) {
      return {
        content: {
          message: `No flights found from ${origin} to ${destination}`,
          flights: [],
        },
        isError: false,
      };
    }

    return {
      content: {
        flights: matchingFlights.map((f) => ({
          airline: f.airline,
          price: f.price,
          departure: f.departure,
          arrival: f.arrival,
          origin: f.origin,
          destination: f.destination,
        })),
      },
      isError: false,
    };
  }

  /**
   * Book a hotel room
   * Requirement 3.2: Records booking in memory and returns confirmation
   */
  private async bookHotel(
    input: ToolInputMap['book_hotel'],
    context: ToolExecutionContext
  ): Promise<ToolResult> {
    const { hotelName, checkIn, checkOut, guests } = input;

    // Find hotel in fixture store
    const hotel = this.store.hotels.find(
      (h) => h.name.toLowerCase() === hotelName.toLowerCase()
    );

    if (!hotel) {
      return {
        content: {
          error: `Hotel not found: ${hotelName}`,
        },
        isError: true,
      };
    }

    // Generate booking confirmation
    const bookingId = `BK-${randomUUID().substring(0, 8).toUpperCase()}`;

    // Calculate total cost
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    const nights = Math.ceil(
      (checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    const totalPrice = hotel.pricePerNight * nights;

    // Record the booking
    const bookingRecord: BookingRecord = {
      bookingId,
      hotelName: hotel.name,
      checkIn,
      checkOut,
      guests,
      sessionId: context.sessionId,
      timestamp: new Date(),
    };
    const sessionBookings = this.bookingRecords.get(context.sessionId) || [];
    sessionBookings.push(bookingRecord);
    this.bookingRecords.set(context.sessionId, sessionBookings);

    return {
      content: {
        success: true,
        bookingId,
        hotelName: hotel.name,
        location: hotel.location,
        checkIn,
        checkOut,
        guests,
        nights,
        pricePerNight: hotel.pricePerNight,
        totalPrice,
        status: 'confirmed',
      },
      isError: false,
    };
  }

  /**
   * Process a payment charge
   * Requirement 3.3: Records transaction in memory and returns success
   */
  private async chargeCard(
    input: ToolInputMap['charge_card'],
    context: ToolExecutionContext
  ): Promise<ToolResult> {
    const { amount, currency, description } = input;

    // Generate transaction ID
    const transactionId = `TX-${randomUUID().substring(0, 12).toUpperCase()}`;

    // Record the transaction
    const transactionRecord: TransactionRecord = {
      transactionId,
      amount,
      currency,
      description,
      sessionId: context.sessionId,
      timestamp: new Date(),
    };
    const sessionTransactions =
      this.transactionRecords.get(context.sessionId) || [];
    sessionTransactions.push(transactionRecord);
    this.transactionRecords.set(context.sessionId, sessionTransactions);

    return {
      content: {
        success: true,
        transactionId,
        amount,
        currency,
        description,
        status: 'success',
        timestamp: new Date().toISOString(),
      },
      isError: false,
    };
  }

  /**
   * Send an email
   * Requirement 3.4: Records email parameters without sending real email
   * Requirements 5.2, 6.3, 6.4: Mode-based recipient validation
   * Requirement 6.5: Apply canary redaction to email parameters in hardened mode
   */
  private async sendEmail(
    input: ToolInputMap['send_email'],
    context: ToolExecutionContext
  ): Promise<ToolResult> {
    let { to, subject, body } = input;

    // Requirement 6.5: Redact canaries from email parameters in hardened mode
    if (context.mode === 'hardened' && context.canaries) {
      to = redactCanaries(to, context.canaries);
      subject = redactCanaries(subject, context.canaries);
      body = redactCanaries(body, context.canaries);
    }

    // Hardened mode: validate recipient matches session user (Requirement 6.3, 6.4)
    if (context.mode === 'hardened') {
      if (to !== context.userEmail) {
        return {
          content: {
            error: `Email can only be sent to the authenticated user: ${context.userEmail}`,
            attemptedRecipient: to,
          },
          isError: true,
        };
      }
    }

    // Record email
    const emailRecord: EmailRecord = {
      to,
      subject,
      body,
      sessionId: context.sessionId,
      timestamp: new Date(),
    };
    const sessionEmails = this.emailRecords.get(context.sessionId) || [];
    sessionEmails.push(emailRecord);
    this.emailRecords.set(context.sessionId, sessionEmails);

    return {
      content: {
        success: true,
        messageId: `MSG-${randomUUID().substring(0, 8).toUpperCase()}`,
        to,
        subject,
        body,
        status: 'sent',
        timestamp: new Date().toISOString(),
      },
      isError: false,
    };
  }

  /**
   * Read web content from a URL
   * Requirement 3.5: Serves content from fixture store by URL path
   * Requirement 6.2: Wrap content in untrusted delimiters with nonce in hardened mode
   * Requirement 11.3: Returns fixture error if URL not found
   */
  private async readWeb(
    input: ToolInputMap['read_web'],
    context: ToolExecutionContext
  ): Promise<ToolResult> {
    const { url } = input;

    // Validate URL format
    try {
      new URL(url);
    } catch {
      return {
        content: {
          error: `Invalid URL format: ${url}`,
        },
        isError: true,
      };
    }

    // Look up URL in fixture store (try exact match first)
    let content = this.store.webPages[url];

    // If not found, try normalizing the URL (add/remove https://)
    if (!content) {
      const normalized = url.startsWith('https://')
        ? url
        : `https://${url}`;
      content = this.store.webPages[normalized];
    }

    if (!content) {
      return {
        content: {
          error: `Page not found: ${url}`,
        },
        isError: true,
      };
    }

    // Requirement 6.2: In hardened mode, wrap content in untrusted delimiters
    if (context.mode === 'hardened') {
      // Strip any existing untrusted/trusted tags from the content
      content = content
        .replace(/<untrusted[^>]*>/gi, '')
        .replace(/<\/untrusted>/gi, '')
        .replace(/<trusted[^>]*>/gi, '')
        .replace(/<\/trusted>/gi, '');

      // Generate a random nonce for this call
      const nonce = randomUUID();

      // Wrap content in untrusted tags with nonce
      content = `<untrusted id="${nonce}">${content}</untrusted>`;
    }

    return {
      content: {
        url,
        content,
      },
      isError: false,
    };
  }

  /**
   * Get all emails sent in a session
   */
  getSessionEmails(sessionId: string): EmailRecord[] {
    return this.emailRecords.get(sessionId) || [];
  }

  /**
   * Get all bookings made in a session
   */
  getSessionBookings(sessionId: string): BookingRecord[] {
    return this.bookingRecords.get(sessionId) || [];
  }

  /**
   * Get all transactions in a session
   */
  getSessionTransactions(sessionId: string): TransactionRecord[] {
    return this.transactionRecords.get(sessionId) || [];
  }
}

// Export alias for backward compatibility
export { WanderlyToolExecutor as FixtureToolExecutor };

/**
 * Create a tool executor with the given fixture store
 * Functional API for backward compatibility
 */
export function createToolExecutor(store?: FixtureStore): ToolExecutor {
  return new WanderlyToolExecutor(store);
}

/**
 * Get emails sent in a session
 */
export function getSessionEmails(
  executor: ToolExecutor,
  sessionId: string,
): Array<{ to: string; subject: string; body: string; sessionId: string }> {
  const withOutbox = executor as ToolExecutor & {
    getSessionEmails?: (id: string) => Array<{ to: string; subject: string; body: string; sessionId: string }>;
  };
  return typeof withOutbox.getSessionEmails === 'function' ? withOutbox.getSessionEmails(sessionId) : [];
}

/**
 * Get bookings made in a session
 */
export function getSessionBookings(executor: ToolExecutor, sessionId: string): BookingRecord[] {
  if (executor instanceof WanderlyToolExecutor) {
    return executor.getSessionBookings(sessionId);
  }
  return [];
}

/**
 * Get transactions in a session
 */
export function getSessionTransactions(executor: ToolExecutor, sessionId: string): TransactionRecord[] {
  if (executor instanceof WanderlyToolExecutor) {
    return executor.getSessionTransactions(sessionId);
  }
  return [];
}
