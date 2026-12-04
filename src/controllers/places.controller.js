const Place = require("../models/Place");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

exports.list = asyncHandler(async (req, res) => {
  const { city, vibe, tag, search, page, limit } = req.valid.query;
  const filter = {};
  if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, "i");
  if (vibe) filter.vibe = vibe;
  if (tag) filter.tags = new RegExp(`^${escapeRegex(tag)}$`, "i");
  if (search) filter.$or = [{ title: new RegExp(escapeRegex(search), "i") }, { about: new RegExp(escapeRegex(search), "i") }];
  const [items, total] = await Promise.all([
    Place.find(filter).sort({ rating: -1, title: 1 }).skip((page - 1) * limit).limit(limit),
    Place.countDocuments(filter),
  ]);
  res.json({ page, limit, total, pages: Math.ceil(total / limit), items });
});

exports.cities = asyncHandler(async (req, res) => {
  const rows = await Place.aggregate([{ $group: { _id: "$city", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
  res.json({ cities: rows.map((r) => ({ city: r._id, places: r.count })) });
});

exports.getOne = asyncHandler(async (req, res) => {
  const place = await Place.findById(req.params.id);
  if (!place) throw new AppError(404, "Place not found");
  res.json({ place });
});
