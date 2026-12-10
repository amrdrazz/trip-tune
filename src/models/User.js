const mongoose = require("mongoose");

const PERSONALITIES = ["creative", "social", "organized", "analytical"];

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    username: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    personality: { type: String, enum: PERSONALITIES },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    verified: { type: Boolean, default: false },
    reset: {
      type: new mongoose.Schema(
        { tokenHash: String, expiresAt: Date },
        { _id: false }
      ),
      select: false,
    },
    verification: {
      type: new mongoose.Schema(
        { codeHash: String, expiresAt: Date, attempts: { type: Number, default: 0 } },
        { _id: false }
      ),
      select: false,
    },
  },
  { timestamps: true }
);

userSchema.methods.toPublic = function () {
  return { id: this._id, email: this.email, username: this.username, personality: this.personality, role: this.role, verified: this.verified, createdAt: this.createdAt };
};

module.exports = mongoose.model("User", userSchema);
module.exports.PERSONALITIES = PERSONALITIES;
