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

// Admin dashboard: bilingual copy for the records the site shows.
const arText = (max) => z.string().trim().max(max).optional();
const imageUrl = z.union([z.string().trim().url().max(500), z.literal("")]).optional();
// The admin form sends the whole list of photos a record shows in its slider.
const photoLink = z.string().trim().max(500).refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Image links start with http");
const imageList = z.array(photoLink).max(10).optional();
const tagList = z.array(z.string().trim().min(1).max(40)).max(12).optional();

const adminPlaceBase = {
  title: z.string().trim().min(2).max(120),
  titleAr: arText(120),
  about: arText(2000),
  aboutAr: arText(2000),
  location: arText(200),
  locationAr: arText(200),
  city: z.string().trim().min(1).max(60),
  vibe: z.enum(PERSONALITIES).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  tags: tagList,
  tagsAr: tagList,
  image: imageUrl,
  images: imageList,
};
exports.adminPlaceCreate = z.object(adminPlaceBase);
exports.adminPlaceUpdate = z.object({ ...adminPlaceBase, title: adminPlaceBase.title.optional(), city: adminPlaceBase.city.optional() });

const adminHotelBase = {
  name: z.string().trim().min(2).max(160),
  nameAr: arText(160),
  about: arText(2000),
  aboutAr: arText(2000),
  location: arText(200),
  locationAr: arText(200),
  city: z.string().trim().min(1).max(60),
  rating: z.coerce.number().min(0).max(5).optional(),
  priceText: arText(80),
  priceMin: z.coerce.number().min(0).max(100000).optional(),
  priceMax: z.coerce.number().min(0).max(100000).optional(),
  image: imageUrl,
  images: imageList,
};
exports.adminHotelCreate = z.object(adminHotelBase);
exports.adminHotelUpdate = z.object({ ...adminHotelBase, name: adminHotelBase.name.optional(), city: adminHotelBase.city.optional() });
