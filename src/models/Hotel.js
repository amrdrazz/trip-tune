const mongoose = require("mongoose");

const hotelSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    // Arabic copy entered from the admin dashboard; seeded rows keep using the
    // frontend i18n content file.
    nameAr: String,
    aboutAr: String,
    locationAr: String,
    about: String,
    location: String,
    city: { type: String, index: true },
    facilities: [String],
    priceMin: Number, // USD per night, approximate
    priceMax: Number,
    priceText: String,
    rating: Number,
    images: [String],
    mapLink: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Hotel", hotelSchema);
