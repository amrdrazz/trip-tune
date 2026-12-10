const { z } = require("zod");
const { PERSONALITIES } = require("../models/User");

const email = z.string().trim().toLowerCase().email();
const num = z.coerce.number();

exports.register = z.object({
  email,
  username: z.string().trim().min(3).max(30).regex(/^[\w.-]+$/, "Letters, numbers, _ . - only"),
  password: z.string().min(8).max(100),
  personality: z.enum(PERSONALITIES).optional(),
});
exports.verify = z.object({ email, code: z.string().trim().regex(/^\d{6}$/, "Code is 6 digits") });
exports.resend = z.object({ email });
exports.login = z.object({ identifier: z.string().trim().min(1), password: z.string().min(1) });
exports.forgot = z.object({ email });
exports.reset = z.object({ token: z.string().trim().min(32).max(200), password: z.string().min(8).max(100) });
exports.updateMe = z.object({ username: z.string().trim().min(3).max(30).regex(/^[\w.-]+$/).optional(), personality: z.enum(PERSONALITIES).optional() }).refine((v) => v.username || v.personality, "Nothing to update");

const paging = { page: num.int().min(1).default(1), limit: num.int().min(1).max(100).default(20) };
exports.placesQuery = z.object({ city: z.string().optional(), vibe: z.enum(PERSONALITIES).optional(), tag: z.string().optional(), search: z.string().max(100).optional(), ...paging });
exports.hotelsQuery = z.object({ city: z.string().optional(), minPrice: num.min(0).optional(), maxPrice: num.min(0).optional(), minRating: num.min(0).max(5).optional(), ...paging });
const slotEnum = z.enum(["morning", "afternoon", "evening"]);
const daySelection = z.object({
  slots: z.array(z.object({ slot: slotEnum, placeId: z.string().trim().min(1) })).min(1).max(4),
});

exports.plan = z.object({
  city: z.string().trim().min(1),
  days: z.coerce.number().int().min(1).max(4),
  budget: z.enum(["low", "medium", "high"]).default("medium"),
  interests: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  // Optional seed so a plan can be regenerated reproducibly; omit it for a fresh random plan.
  seed: num.int().min(0).max(2147483647).optional(),
  // An edited itinerary: when present the server builds the plan from these places instead of generating one.
  hotelId: z.string().trim().min(1).nullable().optional(),
  itinerary: z.array(daySelection).min(1).max(4).optional(),
}).refine((v) => !v.itinerary || v.itinerary.length === v.days, "Itinerary days must match days");
