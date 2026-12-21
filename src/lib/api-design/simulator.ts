// Fake in-browser backend for the API Design simulator.
//
// This is the "server" the phone UI talks to. It is deliberately a pure
// function — handleRequest(db, request) -> { db, response } — so the
// exact same logic the page runs can be unit-tested in Node, and so a
// future concept simulator (rate limiting, pagination, ...) can reuse
// the seed data and request/response shapes instead of starting over.
//
// The lesson it encodes:
//   GET  reads, never changes state (safe to retry).
//   POST creates a child resource; with an Idempotency-Key, a retry of
//        the same purchase returns the stored booking instead of
//        charging again. A new key is a new purchase.
//   Buying a booked ticket is a 409 with an error envelope.

export type SimEvent = {
  id: number;
  name: string;
  date: string;
  venue_id: number;
  price_cents: number;
};

export type SimVenue = {
  id: number;
  name: string;
  city: string;
  capacity: number;
};

export type SimTicket = {
  id: string;
  event_id: number;
  seat: string;
  status: "available" | "booked";
  price_cents: number;
};

export type SimBooking = {
  id: number;
  event_id: number;
  ticket_id: string;
  seat: string;
  total_cents: number;
  status: "confirmed";
  idempotency_key: string;
};

export type SimDb = {
  events: SimEvent[];
  venues: SimVenue[];
  tickets: SimTicket[];
  bookings: SimBooking[];
  nextBookingId: number;
};

export type SimRequest = {
  method: "GET" | "POST";
  path: string;
  headers?: Record<string, string>;
  body?: Record<string, unknown>;
};

export type SimResponse = {
  status: number;
  body: Record<string, unknown>;
  /** One-line teaching note shown under the response in the wire log. */
  note: string;
};

export function seedDb(): SimDb {
  return {
    events: [
      { id: 123, name: "Neon Skyline Live", date: "2026-12-25", venue_id: 9, price_cents: 10000 },
      { id: 124, name: "Harbor Lights Jazz", date: "2026-12-27", venue_id: 10, price_cents: 6500 },
      { id: 125, name: "Winter Code Conf", date: "2027-01-09", venue_id: 9, price_cents: 15000 },
    ],
    venues: [
      { id: 9, name: "Skyline Arena", city: "San Jose", capacity: 18000 },
      { id: 10, name: "Pier Hall", city: "San Francisco", capacity: 2400 },
    ],
    tickets: [
      { id: "t-a1", event_id: 123, seat: "A1", status: "available", price_cents: 10000 },
      { id: "t-a2", event_id: 123, seat: "A2", status: "available", price_cents: 10000 },
      { id: "t-a3", event_id: 123, seat: "A3", status: "booked", price_cents: 10000 },
      { id: "t-b1", event_id: 123, seat: "B1", status: "available", price_cents: 8000 },
      { id: "t-j1", event_id: 124, seat: "J1", status: "available", price_cents: 6500 },
      { id: "t-j2", event_id: 124, seat: "J2", status: "available", price_cents: 6500 },
      { id: "t-c1", event_id: 125, seat: "C1", status: "available", price_cents: 15000 },
    ],
    bookings: [],
    nextBookingId: 789,
  };
}

function cloneDb(db: SimDb): SimDb {
  return {
    events: db.events.map((row) => ({ ...row })),
    venues: db.venues.map((row) => ({ ...row })),
    tickets: db.tickets.map((row) => ({ ...row })),
    bookings: db.bookings.map((row) => ({ ...row })),
    nextBookingId: db.nextBookingId,
  };
}

function errorBody(code: string, message: string): Record<string, unknown> {
  return { error: { code, message } };
}

function bookingBody(booking: SimBooking, replayed: boolean): Record<string, unknown> {
  return {
    id: booking.id,
    event_id: booking.event_id,
    ticket_id: booking.ticket_id,
    seat: booking.seat,
    total_cents: booking.total_cents,
    status: booking.status,
    ...(replayed ? { replayed: true } : {}),
  };
}

/**
 * Run one fake network call against the fake database.
 * Never mutates the input db; returns the next db alongside the response.
 */
export function handleRequest(
  db: SimDb,
  request: SimRequest,
): { db: SimDb; response: SimResponse } {
  const next = cloneDb(db);
  const { method, path } = request;
  const segments = path.split("/").filter(Boolean);

  const notFound = (what: string): { db: SimDb; response: SimResponse } => ({
    db: next,
    response: {
      status: 404,
      body: errorBody("not_found", `${what} not found`),
      note: "404 — the URL names a resource that does not exist. Nothing changed in the DB.",
    },
  });

  // GET /events — the home-screen list.
  if (method === "GET" && path === "/events") {
    return {
      db: next,
      response: {
        status: 200,
        body: { events: next.events },
        note: "200 — a collection. Plural noun = many rows. GET never changes state.",
      },
    };
  }

  // GET /events/{id} — one event; venue_id is the pointer to follow next.
  if (method === "GET" && segments.length === 2 && segments[0] === "events") {
    const event = next.events.find((row) => row.id === Number(segments[1]));
    if (!event) return notFound(`Event ${segments[1]}`);
    return {
      db: next,
      response: {
        status: 200,
        body: { ...event },
        note: `200 — one resource. venue_id: ${event.venue_id} tells the phone where to go next: GET /venues/${event.venue_id}.`,
      },
    };
  }

  // GET /venues/{id}
  if (method === "GET" && segments.length === 2 && segments[0] === "venues") {
    const venue = next.venues.find((row) => row.id === Number(segments[1]));
    if (!venue) return notFound(`Venue ${segments[1]}`);
    return {
      db: next,
      response: {
        status: 200,
        body: { ...venue },
        note: "200 — the venue is its own resource, not copied into every event.",
      },
    };
  }

  // GET /events/{id}/tickets — children of one event.
  if (
    method === "GET" &&
    segments.length === 3 &&
    segments[0] === "events" &&
    segments[2] === "tickets"
  ) {
    const event = next.events.find((row) => row.id === Number(segments[1]));
    if (!event) return notFound(`Event ${segments[1]}`);
    return {
      db: next,
      response: {
        status: 200,
        body: { tickets: next.tickets.filter((row) => row.event_id === event.id) },
        note: "200 — nested path reads as a place: the tickets that live under this event.",
      },
    };
  }

  // POST /events/{id}/bookings — create a booking under an event.
  if (
    method === "POST" &&
    segments.length === 3 &&
    segments[0] === "events" &&
    segments[2] === "bookings"
  ) {
    const event = next.events.find((row) => row.id === Number(segments[1]));
    if (!event) return notFound(`Event ${segments[1]}`);

    const key = request.headers?.["Idempotency-Key"] ?? "";
    // store.has(key) -> return store.get(key): the retry of a purchase
    // that already succeeded gets the stored result, no second charge.
    const existing = key
      ? next.bookings.find((row) => row.idempotency_key === key)
      : undefined;
    if (existing) {
      return {
        db: next,
        response: {
          status: 200,
          body: bookingBody(existing, true),
          note: `200 replayed — Idempotency-Key "${key}" already has booking ${existing.id}. Stored result returned, NO second charge.`,
        },
      };
    }

    const ticketId = String(request.body?.ticket_id ?? "");
    const ticket = next.tickets.find(
      (row) => row.id === ticketId && row.event_id === event.id,
    );
    if (!ticket) return notFound(`Ticket ${ticketId || "(missing)"}`);

    if (ticket.status === "booked") {
      return {
        db: next,
        response: {
          status: 409,
          body: errorBody(
            "ticket_unavailable",
            `Seat ${ticket.seat} is already booked`,
          ),
          note: "409 Conflict — the request was well-formed, but current state says no. Error envelope: code + message the UI can act on.",
        },
      };
    }

    ticket.status = "booked";
    const booking: SimBooking = {
      id: next.nextBookingId,
      event_id: event.id,
      ticket_id: ticket.id,
      seat: ticket.seat,
      total_cents: ticket.price_cents,
      status: "confirmed",
      idempotency_key: key,
    };
    next.nextBookingId += 1;
    next.bookings.push(booking);
    return {
      db: next,
      response: {
        status: 201,
        body: bookingBody(booking, false),
        note: `201 Created — new booking row ${booking.id}, seat ${ticket.seat} flipped to booked, one charge. The id in the response is the address of the new resource.`,
      },
    };
  }

  // GET /bookings/{id} — the confirmation screen re-reads its resource.
  if (method === "GET" && segments.length === 2 && segments[0] === "bookings") {
    const booking = next.bookings.find((row) => row.id === Number(segments[1]));
    if (!booking) return notFound(`Booking ${segments[1]}`);
    return {
      db: next,
      response: {
        status: 200,
        body: bookingBody(booking, false),
        note: "200 — confirmation is just GET on the resource the POST created. Safe to retry forever.",
      },
    };
  }

  return notFound(`${method} ${path}`);
}

/** Charges so far = bookings created. The number idempotency protects. */
export function chargeCount(db: SimDb): number {
  return db.bookings.length;
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}
