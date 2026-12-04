const mongoose = require("mongoose");

// A saved plan is a snapshot, so it stays the same even if places/hotels change later.
const planSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: String,
    city: String,
    days: Number,
    budget: String,
    interests: [String],
    hotel: mongoose.Schema.Types.Mixed,
    itinerary: [mongoose.Schema.Types.Mixed],
    cost: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Plan", planSchema);
