const mongoose = require("mongoose");

const placeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, unique: true },
    // Arabic copy entered from the admin dashboard. Empty for the seeded rows,
    // which get their Arabic text from the frontend i18n content file instead.
    titleAr: String,
    aboutAr: String,
    locationAr: String,
    about: String,
    location: String,
    city: { type: String, index: true },
    bestTime: String,
    crowdedTime: String,
    ticket: String,
    kids: String,
    facilities: String,
    rating: Number,
    tags: [String],
    tagsAr: [String],
    tips: String,
    warnings: String,
    value: String,
    mapLink: String,
    video: String,
    images: [String],
    vibe: { type: String, enum: ["creative", "social", "organized", "analytical"], index: true },
  },
  { timestamps: true }
);

placeSchema.index({ title: "text", about: "text", tags: "text" });

module.exports = mongoose.model("Place", placeSchema);
