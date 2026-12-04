const Place = require("../models/Place");
const Hotel = require("../models/Hotel");
const Plan = require("../models/Plan");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { generatePlan, FALLBACK_CITY } = require("../services/planGenerator");

const exact = (s) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");

async function build(input, personality) {
  const hotels = await Hotel.find({ city: exact(input.city) });
  if (!hotels.length) {
    const cities = await Hotel.distinct("city");
    throw new AppError(400, `City not supported. Available: ${cities.sort().join(", ")}`);
  }
  const city = hotels[0].city;
  let places = await Place.find({ city });
  const fallback = FALLBACK_CITY[city];
  if (fallback) {
    const own = new Set(places.map((p) => String(p._id)));
    places = places.concat((await Place.find({ city: fallback })).filter((p) => !own.has(String(p._id))));
  }
  return generatePlan({ ...input, city, personality }, { places, hotels });
}

exports.cities = asyncHandler(async (req, res) => {
  res.json({ cities: (await Hotel.distinct("city")).sort() });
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
