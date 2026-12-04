const Place = require("../models/Place");
const Hotel = require("../models/Hotel");
const Plan = require("../models/Plan");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { generatePlan, FALLBACK_CITY } = require("../services/planGenerator");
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

exports.create = asyncHandler(async (req, res) => {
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
