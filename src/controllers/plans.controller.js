const Place = require("../models/Place");
const Hotel = require("../models/Hotel");
const Plan = require("../models/Plan");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { generatePlan, buildFromSelection, FALLBACK_CITY } = require("../services/planGenerator");
const { REGIONS } = require("../services/areas");

const exact = (s) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

async function build(input, personality) {
  const region = Object.keys(REGIONS).find((r) => r.toLowerCase() === input.city.toLowerCase());
  let city, hotels, places;
  if (region) {
    // A region without hotels of its own (Fayoum, Western Desert): plan from its places only.
    city = region;
    hotels = [];
    places = (await Place.find({})).filter(REGIONS[region]);
  } else {
    hotels = await Hotel.find({ city: exact(input.city) });
    if (!hotels.length) {
      throw new AppError(400, `City not supported. Available: ${(await supportedCities()).join(", ")}`);
    }
    city = hotels[0].city;
    places = await Place.find({ city });
    const fallback = FALLBACK_CITY[city];
    if (fallback) {
      const own = new Set(places.map((p) => String(p._id)));
      places = places.concat((await Place.find({ city: fallback })).filter((p) => !own.has(String(p._id))));
    }
  }
  return generatePlan({ ...input, city, personality }, { places, hotels });
}

// An itinerary the user edited by hand: load the places and the hotel, then build the same plan shape.
async function fromSelection(input) {
  const ids = [...new Set(input.itinerary.flatMap((d) => d.slots.map((s) => s.placeId)))];
  const found = await Place.find({ _id: { $in: ids } });
  const byId = new Map(found.map((p) => [String(p._id), p]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length) throw new AppError(400, "Some of the selected places were not found");
  const daysPlaces = input.itinerary.map((d) => d.slots.map((s) => ({ slot: s.slot, place: byId.get(s.placeId) })));
  let hotel = null;
  if (input.hotelId) {
    hotel = await Hotel.findById(input.hotelId);
    if (!hotel) throw new AppError(400, "Hotel not found");
  }
  return buildFromSelection({ ...input, interests: input.interests || [] }, { daysPlaces, hotel });
}

async function supportedCities() {
  const list = await Hotel.distinct("city");
  const all = await Place.find({});
  for (const [region, test] of Object.entries(REGIONS)) if (all.filter(test).length >= 3) list.push(region);
  return list.sort();
}

exports.cities = asyncHandler(async (req, res) => {
  res.json({ cities: await supportedCities() });
});

exports.generate = asyncHandler(async (req, res) => {
  res.json({ plan: await build(req.valid.body) });
});

// Rebuild a plan from an edited itinerary without saving it, so the page can show the new cost live.
exports.preview = asyncHandler(async (req, res) => {
  if (!req.valid.body.itinerary) throw new AppError(400, "Itinerary is required");
  res.json({ plan: await fromSelection(req.valid.body) });
});

// Save an edited plan the user already has.
exports.update = asyncHandler(async (req, res) => {
  const plan = await Plan.findOne({ _id: req.params.id, user: req.user._id });
  if (!plan) throw new AppError(404, "Plan not found");
  if (!req.valid.body.itinerary) throw new AppError(400, "Itinerary is required");
  const built = await fromSelection(req.valid.body);
  plan.set(built);
  await plan.save();
  res.json({ plan });
});

exports.create = asyncHandler(async (req, res) => {
  if (req.valid.body.itinerary) {
    const edited = await fromSelection(req.valid.body);
    const saved = await Plan.create({ ...edited, user: req.user._id });
    return res.status(201).json({ plan: saved });
  }
  const plan = await build(req.valid.body, req.user.personality);
  const saved = await Plan.create({ ...plan, user: req.user._id });
  res.status(201).json({ plan: saved });
});

exports.list = asyncHandler(async (req, res) => {
  const items = await Plan.find({ user: req.user._id }).sort({ createdAt: -1 }).select("title city days budget cost.total createdAt");
  res.json({ items });
});

exports.getOne = asyncHandler(async (req, res) => {
  const plan = await Plan.findOne({ _id: req.params.id, user: req.user._id });
  if (!plan) throw new AppError(404, "Plan not found");
  res.json({ plan });
});

exports.remove = asyncHandler(async (req, res) => {
  const r = await Plan.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) throw new AppError(404, "Plan not found");
  res.status(204).end();
});
