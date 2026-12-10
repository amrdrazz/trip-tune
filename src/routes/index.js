const { Router } = require("express");
const validate = require("../middleware/validate");
const { requireAuth, requireAdmin } = require("../middleware/auth");
const { authLimiter } = require("../middleware/rateLimit");
const s = require("./schemas");
const auth = require("../controllers/auth.controller");
const users = require("../controllers/users.controller");
const places = require("../controllers/places.controller");
const hotels = require("../controllers/hotels.controller");
const plans = require("../controllers/plans.controller");
const maintenance = require("../controllers/maintenance.controller");
const admin = require("../controllers/admin.controller");

const r = Router();

r.get("/health", (req, res) => res.json({ status: "ok", time: new Date().toISOString() }));

r.post("/auth/register", authLimiter, validate(s.register), auth.register);
r.post("/auth/verify", authLimiter, validate(s.verify), auth.verify);
r.post("/auth/resend-code", authLimiter, validate(s.resend), auth.resendCode);
r.post("/auth/login", authLimiter, validate(s.login), auth.login);
r.post("/auth/forgot-password", authLimiter, validate(s.forgot), auth.forgotPassword);
r.post("/auth/reset-password", authLimiter, validate(s.reset), auth.resetPassword);

r.get("/users/me", requireAuth, users.me);
r.patch("/users/me", requireAuth, validate(s.updateMe), users.updateMe);

r.get("/places", validate(s.placesQuery, "query"), places.list);
r.get("/places/cities", places.cities);
r.get("/places/:id", places.getOne);

r.get("/hotels", validate(s.hotelsQuery, "query"), hotels.list);
r.get("/hotels/:id", hotels.getOne);

r.get("/plans/cities", plans.cities);
r.post("/plans/generate", validate(s.plan), plans.generate);
r.post("/plans", requireAuth, validate(s.plan), plans.create);
r.post("/plans/preview", validate(s.plan), plans.preview);
r.patch("/plans/:id", requireAuth, validate(s.plan), plans.update);
r.get("/plans", requireAuth, plans.list);
r.get("/plans/:id", requireAuth, plans.getOne);
r.delete("/plans/:id", requireAuth, plans.remove);

r.get("/cleanup-users", maintenance.cleanupUsers);

// Admin dashboard: statistics and managing places and hotels. Read-only for everyone else.
const adminOnly = [requireAuth, requireAdmin];
r.get("/admin/stats", adminOnly, admin.stats);
r.post("/admin/places", adminOnly, validate(s.adminPlaceCreate), admin.createPlace);
r.patch("/admin/places/:id", adminOnly, validate(s.adminPlaceUpdate), admin.updatePlace);
r.delete("/admin/places/:id", adminOnly, admin.deletePlace);
r.post("/admin/hotels", adminOnly, validate(s.adminHotelCreate), admin.createHotel);
r.patch("/admin/hotels/:id", adminOnly, validate(s.adminHotelUpdate), admin.updateHotel);
r.delete("/admin/hotels/:id", adminOnly, admin.deleteHotel);

module.exports = r;
