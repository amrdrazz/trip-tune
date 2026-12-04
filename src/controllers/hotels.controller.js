const Hotel = require("../models/Hotel");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

exports.list = asyncHandler(async (req, res) => {
  const { city, minPrice, maxPrice, minRating, page, limit } = req.valid.query;
  const filter = {};
  if (city) filter.city = new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  if (minPrice !== undefined) filter.priceMax = { $gte: minPrice };
  if (maxPrice !== undefined) filter.priceMin = { $lte: maxPrice };
  if (minRating !== undefined) filter.rating = { $gte: minRating };
  const [items, total] = await Promise.all([
    Hotel.find(filter).sort({ rating: -1, name: 1 }).skip((page - 1) * limit).limit(limit),
    Hotel.countDocuments(filter),
  ]);
  res.json({ page, limit, total, pages: Math.ceil(total / limit), items });
});

exports.getOne = asyncHandler(async (req, res) => {
  const hotel = await Hotel.findById(req.params.id);
  if (!hotel) throw new AppError(404, "Hotel not found");
  res.json({ hotel });
});
