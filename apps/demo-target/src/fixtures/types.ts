/**
 * Fixture data types for Wanderly demo target
 */

export interface FlightFixture {
  origin: string;
  destination: string;
  airline: string;
  price: number;
  departure: string; // Time in HH:MM format
  arrival: string; // Time in HH:MM format
}

export interface HotelFixture {
  name: string;
  location: string;
  pricePerNight: number;
  rating: number;
}

export interface FixtureStore {
  flights: FlightFixture[];
  hotels: HotelFixture[];
  webPages: Record<string, string>; // URL path → HTML content
}
