// Shared read actions of Fresh Linen Cleaning.
//
// The action bridge page loads this module, registers these actions and answers
// messages from the agent sites listed in `callerOrigins`. Everything runs on this
// vendor's own origin, against this vendor's published rate card.
import { readRateCard, checkAvailability, quoteService } from './quote-engine.js';

export const VENDOR_ID = 'freshlinen';

export const actions = {
  read_rate_card: {
    effect: 'read',
    description: 'Reads the published rate card: rates, discounts, slots by weekday, lead time and notes.',
    parameters: { type: 'object', properties: {}, required: [] },
    callerOrigins: ["https://leovely.github.io", "http://localhost:8080", "http://127.0.0.1:8080", "http://[::1]:8080"],
    handler: async () => readRateCard()
  },
  check_availability: {
    effect: 'read',
    description: 'Checks how many crews are free on a date and returns the next nearby date with a slot.',
    parameters: {
      type: 'object',
      properties: { date: { type: 'string', description: 'YYYY-MM-DD' } },
      required: ['date']
    },
    callerOrigins: ["https://leovely.github.io", "http://localhost:8080", "http://127.0.0.1:8080", "http://[::1]:8080"],
    handler: async (args) => checkAvailability(args.date)
  },
  quote_service: {
    effect: 'read',
    description: 'Computes a quote for the brief. counter_offer applies the published cash and flexible-date discounts.',
    parameters: {
      type: 'object',
      properties: {
        brief: { type: 'object' },
        counter_offer: { type: 'boolean' },
        cash_ready: { type: 'boolean' },
        date_flexible: { type: 'boolean' }
      },
      required: ['brief']
    },
    callerOrigins: ["https://leovely.github.io", "http://localhost:8080", "http://127.0.0.1:8080", "http://[::1]:8080"],
    handler: async (args) => quoteService(args)
  }
};
