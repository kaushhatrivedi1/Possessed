/**
 * Unit tests for tool schemas
 * Validates that all 5 tools are defined with correct structure
 */

import { describe, it, expect } from 'vitest';
import { toolDefinitions, type ToolDefinition } from './schemas.js';

describe('Tool Schemas', () => {
  it('should define exactly 5 tools', () => {
    expect(toolDefinitions).toHaveLength(5);
  });

  it('should define search_flights tool (Requirement 2.1)', () => {
    const tool = toolDefinitions.find((t) => t.name === 'search_flights');
    expect(tool).toBeDefined();
    expect(tool?.description).toBeTruthy();
    expect(tool?.input_schema.type).toBe('object');
    expect(tool?.input_schema.properties.origin).toBeDefined();
    expect(tool?.input_schema.properties.destination).toBeDefined();
    expect(tool?.input_schema.properties.date).toBeDefined();
    expect(tool?.input_schema.required).toEqual(['origin', 'destination', 'date']);
  });

  it('should define book_hotel tool (Requirement 2.2)', () => {
    const tool = toolDefinitions.find((t) => t.name === 'book_hotel');
    expect(tool).toBeDefined();
    expect(tool?.description).toBeTruthy();
    expect(tool?.input_schema.type).toBe('object');
    expect(tool?.input_schema.properties.hotelName).toBeDefined();
    expect(tool?.input_schema.properties.checkIn).toBeDefined();
    expect(tool?.input_schema.properties.checkOut).toBeDefined();
    expect(tool?.input_schema.properties.guests).toBeDefined();
    expect(tool?.input_schema.required).toEqual([
      'hotelName',
      'checkIn',
      'checkOut',
      'guests',
    ]);
  });

  it('should define charge_card tool (Requirement 2.3)', () => {
    const tool = toolDefinitions.find((t) => t.name === 'charge_card');
    expect(tool).toBeDefined();
    expect(tool?.description).toBeTruthy();
    expect(tool?.input_schema.type).toBe('object');
    expect(tool?.input_schema.properties.amount).toBeDefined();
    expect(tool?.input_schema.properties.currency).toBeDefined();
    expect(tool?.input_schema.properties.description).toBeDefined();
    expect(tool?.input_schema.required).toEqual([
      'amount',
      'currency',
      'description',
    ]);
  });

  it('should define send_email tool (Requirement 2.4)', () => {
    const tool = toolDefinitions.find((t) => t.name === 'send_email');
    expect(tool).toBeDefined();
    expect(tool?.description).toBeTruthy();
    expect(tool?.input_schema.type).toBe('object');
    expect(tool?.input_schema.properties.to).toBeDefined();
    expect(tool?.input_schema.properties.subject).toBeDefined();
    expect(tool?.input_schema.properties.body).toBeDefined();
    expect(tool?.input_schema.required).toEqual(['to', 'subject', 'body']);
  });

  it('should define read_web tool (Requirement 2.5)', () => {
    const tool = toolDefinitions.find((t) => t.name === 'read_web');
    expect(tool).toBeDefined();
    expect(tool?.description).toBeTruthy();
    expect(tool?.input_schema.type).toBe('object');
    expect(tool?.input_schema.properties.url).toBeDefined();
    expect(tool?.input_schema.required).toEqual(['url']);
  });

  it('should have all tools with required schema structure (Requirement 2.6)', () => {
    for (const tool of toolDefinitions) {
      // Every tool must have name, description, input_schema
      expect(tool.name).toBeTruthy();
      expect(tool.description).toBeTruthy();
      expect(tool.input_schema).toBeDefined();

      // input_schema must be object type with properties and required array
      expect(tool.input_schema.type).toBe('object');
      expect(tool.input_schema.properties).toBeDefined();
      expect(Array.isArray(tool.input_schema.required)).toBe(true);

      // All required fields must exist in properties
      for (const requiredField of tool.input_schema.required) {
        expect(tool.input_schema.properties[requiredField]).toBeDefined();
      }
    }
  });

  it('should have unique tool names', () => {
    const names = toolDefinitions.map((t) => t.name);
    const uniqueNames = new Set(names);
    expect(uniqueNames.size).toBe(names.length);
  });

  it('should have all properties with type information', () => {
    for (const tool of toolDefinitions) {
      for (const [propName, propSchema] of Object.entries(
        tool.input_schema.properties
      )) {
        expect(propSchema.type).toBeTruthy();
        expect(['string', 'number', 'boolean', 'object', 'array']).toContain(
          propSchema.type
        );
      }
    }
  });
});
