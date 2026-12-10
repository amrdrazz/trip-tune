const User = require("../models/User");
const Place = require("../models/Place");
const Hotel = require("../models/Hotel");
const Plan = require("../models/Plan");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WEEK = 7 * 24 * 60 * 60 * 1000;

exports.stats = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - WEEK);
  const [users, verifiedUsers, places, hotels, plans, plansThisWeek, newestUsers] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ verified: true }),
    Place.countDocuments(),
    Hotel.countDocuments(),
    Plan.countDocuments(),
    Plan.countDocuments({ createdAt: { $gte: since } }),
    User.find().sort({ createdAt: -1 }).limit(5).select("username email verified personality createdAt"),
  ]);
  res.json({ stats: { users, verifiedUsers, places, hotels, plans, plansThisWeek }, newestUsers });
});

// A record keeps a list of photos: the slider in the place modal shows all of them.
// The form sends either the whole list (images) or the older single field (image).
function withImages(body) {
  const { image, images, ...rest } = body;
  const data = { ...rest };
  if (images !== undefined) data.images = images.map((u) => u.trim()).filter(Boolean);
  else if (image !== undefined) data.images = image ? [image] : [];
  return data;
}

const placeFields = withImages;
const hotelFields = withImages;

exports.createPlace = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  const clash = await Place.findOne({ title: new RegExp(`^${escapeRegex(body.title)}$`, "i") });
  if (clash) throw new AppError(409, "A place with this name already exists");
  const place = await Place.create(placeFields(body));
  res.status(201).json({ place });
});

exports.updatePlace = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  const place = await Place.findById(req.params.id);
  if (!place) throw new AppError(404, "Place not found");
  if (body.title && body.title !== place.title) {
    const clash = await Place.findOne({ title: new RegExp(`^${escapeRegex(body.title)}$`, "i"), _id: { $ne: place._id } });
    if (clash) throw new AppError(409, "A place with this name already exists");
  }
  Object.assign(place, placeFields(body));
  await place.save();
  res.json({ place });
});

exports.deletePlace = asyncHandler(async (req, res) => {
  const place = await Place.findByIdAndDelete(req.params.id);
  if (!place) throw new AppError(404, "Place not found");
  res.json({ deleted: true, id: req.params.id });
});

exports.createHotel = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  const clash = await Hotel.findOne({ name: new RegExp(`^${escapeRegex(body.name)}$`, "i") });
  if (clash) throw new AppError(409, "A hotel with this name already exists");
  const hotel = await Hotel.create(hotelFields(body));
  res.status(201).json({ hotel });
});

exports.updateHotel = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  const hotel = await Hotel.findById(req.params.id);
  if (!hotel) throw new AppError(404, "Hotel not found");
  if (body.name && body.name !== hotel.name) {
    const clash = await Hotel.findOne({ name: new RegExp(`^${escapeRegex(body.name)}$`, "i"), _id: { $ne: hotel._id } });
    if (clash) throw new AppError(409, "A hotel with this name already exists");
  }
  Object.assign(hotel, hotelFields(body));
  await hotel.save();
  res.json({ hotel });
});

exports.deleteHotel = asyncHandler(async (req, res) => {
  const hotel = await Hotel.findByIdAndDelete(req.params.id);
  if (!hotel) throw new AppError(404, "Hotel not found");
  res.json({ deleted: true, id: req.params.id });
});
