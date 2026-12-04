const User = require("../models/User");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

exports.me = (req, res) => res.json({ user: req.user.toPublic() });

exports.updateMe = asyncHandler(async (req, res) => {
  const { username, personality } = req.valid.body;
  if (username && username !== req.user.username) {
    if (await User.exists({ username })) throw new AppError(409, "Username already exists");
    req.user.username = username;
  }
  if (personality) req.user.personality = personality;
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});
