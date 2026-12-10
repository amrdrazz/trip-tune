// Promote one existing account to admin.
// Usage: node src/scripts/makeAdmin.js someone@example.com   (or set ADMIN_EMAIL)
require("dotenv").config();
const mongoose = require("mongoose");

(async () => {
  const email = (process.argv[2] || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!email) {
    console.error("Usage: node src/scripts/makeAdmin.js <email>");
    process.exit(1);
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI is not set");
    process.exit(1);
  }
  const User = require("../models/User");
  await mongoose.connect(uri, { bufferCommands: false });
  const user = await User.findOneAndUpdate({ email }, { role: "admin" }, { new: true });
  console.log(user ? `${user.email} is now admin` : `No account with ${email}`);
  await mongoose.disconnect();
  process.exit(user ? 0 : 1);
})().catch(async (e) => {
  console.error(e.message);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
