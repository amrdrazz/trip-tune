// Usage: npm run seed   (add --reset to wipe places and hotels first)
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Place = require("../models/Place");
const Hotel = require("../models/Hotel");

async function seed({ reset = false } = {}) {
  const places = require("./places.json");
  const hotels = require("./hotels.json");
  if (reset) await Promise.all([Place.deleteMany({}), Hotel.deleteMany({})]);
  // upsert by title/name so running it twice never duplicates
  await Place.bulkWrite(places.map((p) => ({ updateOne: { filter: { title: p.title }, update: { $set: p }, upsert: true } })));
  await Hotel.bulkWrite(hotels.map((h) => ({ updateOne: { filter: { name: h.name }, update: { $set: h }, upsert: true } })));
  return { places: await Place.countDocuments(), hotels: await Hotel.countDocuments() };
}

module.exports = seed;

if (require.main === module) {
  connectDB()
    .then(() => seed({ reset: process.argv.includes("--reset") }))
    .then((r) => console.log("Seeded:", r))
    .catch((e) => { console.error(e.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}
