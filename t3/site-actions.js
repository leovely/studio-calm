// Site actions the agents can call (spec §3.1 "Handle local site actions").
//
// Each action says what it does, the JSON Schema of its input, and its effect:
//   read         — no change; runs at once
//   write        — changes page state the visitor can undo; the runtime shows it
//   irreversible — waits for the visitor's confirmation in a dialog
//
// The handlers own the logic and every price. An agent can propose a call; it
// cannot change what the call does.

export function createActions(state) {
  return {
    get_project_state: {
      effect: 'read',
      description: 'Reads the page state: the visitor\'s brief, every offer with its full history, and any reservation.',
      parameters: { type: 'object', properties: {}, required: [] },
      handler: async () => state.snapshot(),
    },

    set_project_brief: {
      effect: 'write',
      description: 'Stores the structured brief the visitor gave: services, dates, bedrooms, stairs, budget and the flexibility they accept.',
      parameters: {
        type: 'object',
        properties: {
          services: { type: 'array', items: { type: 'string', enum: ['move', 'clean', 'repair'] } },
          move_date: { type: 'string' },
          clean_date: { type: 'string' },
          repair_date: { type: 'string' },
          date: { type: 'string' },
          bedrooms: { type: 'number', minimum: 0, maximum: 8 },
          stairs_flights: { type: 'number', minimum: 0, maximum: 20 },
          budget_total: { type: 'number', minimum: 0 },
          cash_ready: { type: 'boolean' },
          date_flexible: { type: 'boolean' },
          packing: { type: 'boolean' },
          deep_clean: { type: 'boolean' },
          repair_tasks: { type: 'array', items: { type: 'string' } },
          repair_note: { type: 'string' },
          notes: { type: 'string' },
        },
        required: [],
      },
      handler: async (args) => state.setBrief(args),
    },

    record_offer: {
      effect: 'write',
      description: 'Records one vendor quote exactly as the vendor agent returned it. A newer revision of the same vendor replaces the current offer and keeps the history.',
      parameters: {
        type: 'object',
        properties: {
          offer: { type: 'object', description: 'The quote object returned by the vendor agent.' },
          broker: { type: 'string', description: 'Which broker agent recorded it.' },
        },
        required: ['offer'],
      },
      handler: async (args) => state.recordOffer(args.offer),
    },

    rank_offers: {
      effect: 'read',
      description: 'Ranks the recorded offers per service by price, whether the vendor can serve the requested date, and its rating. Returns the best option per service and the total.',
      parameters: {
        type: 'object',
        properties: { budget_total: { type: 'number', minimum: 0 } },
        required: [],
      },
      handler: async (args) => state.rank(args),
    },

    reserve_slot: {
      effect: 'irreversible',
      description: 'Holds the vendor\'s slot for a quoted offer. This is a demo reservation: no payment is taken and nothing is booked in the real world.',
      parameters: {
        type: 'object',
        properties: {
          quote_id: { type: 'string', description: 'The quote_id of the offer to hold.' },
          date: { type: 'string', description: 'The date the vendor quoted.' },
          name: { type: 'string', description: 'The name for the reservation.' },
        },
        required: ['quote_id', 'date', 'name'],
      },
      handler: async (args) => state.reserve(args),
    },
  };
}
