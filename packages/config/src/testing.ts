import { defineEvent, type EventConfig } from "./event";
import { PRESETS } from "./fields";

/** A small valid event for tests: solo, free and open to SRM. */
export function sampleEvent(overrides: Partial<EventConfig> = {}): EventConfig {
  return defineEvent({
    schemaVersion: 1,
    eventId: "evt_1",
    slug: "hackfest",
    name: "HackFest",
    tagline: "Build something in a weekend",
    description: "A weekend hackathon.",
    rules: "Be kind.",
    faqs: [],
    contacts: [{ name: "Asha", email: "asha@example.com", phone: "9876543210" }],
    dates: {
      registration: { start: "2027-02-01", end: "2027-02-10" },
      shortlisting: { start: "2027-02-11", end: "2027-02-14" },
      event: { start: "2027-02-20", end: "2027-02-21" },
    },
    participation: { type: "solo" },
    audience: ["srm"],
    pricing: { type: "free" },
    targetHeadcount: 200,
    venues: [{ id: "v1", name: "Main Hall" }],
    fields: [PRESETS.name, PRESETS.ra],
    ...overrides,
  });
}
