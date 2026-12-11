process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret";
process.env.MONGODB_URI = "mongodb://unused";

const mongoose = require("mongoose");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongod, app, User, email;
const { describe, test, before, after } = require("node:test");
const expect = require("./expect");
const emailService = require("../src/services/email");
let lastCode;
emailService.sendVerificationCode = async (to, code) => { lastCode = code; };

before(async () => {
  mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri(), { bufferCommands: false }); User = require("../src/models/User");
  await require("../src/seed/seed")(); app = require("../src/app");
});
after(async () => { await mongoose.disconnect(); await mongod.stop(); });

const creds = { email: "amr@example.com", username: "amr", password: "password123", personality: "creative" };
let token;

describe("basics", () => {
  test("health + root", async () => {
    expect((await request(app).get("/api/health")).body.status).toBe("ok");
    expect((await request(app).get("/")).body.name).toBe("Trip Tune API");
  });
  test("404 json", async () => {
    const r = await request(app).get("/api/nope");
    expect(r.status).toBe(404);
  });
});

describe("auth", () => {
  test("validation errors", async () => {
    const r = await request(app).post("/api/auth/register").send({ email: "bad", username: "a", password: "1" });
    expect(r.status).toBe(400);
    expect(r.body.details.length).toBeGreaterThan(2);
  });
  test("login before verify is blocked", async () => {
    expect((await request(app).post("/api/auth/register").send(creds)).status).toBe(201);
    const r = await request(app).post("/api/auth/login").send({ identifier: creds.email, password: creds.password });
    expect(r.status).toBe(403);
  });
  test("wrong code then right code", async () => {
    const bad = await request(app).post("/api/auth/verify").send({ email: creds.email, code: lastCode === "000000" ? "111111" : "000000" });
    expect(bad.status).toBe(400);
    const ok = await request(app).post("/api/auth/verify").send({ email: creds.email, code: lastCode });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toBeTruthy();
    expect(JSON.stringify(ok.body)).not.toMatch(/passwordHash|verification/);
  });
  test("duplicate email/username rejected after verify", async () => {
    expect((await request(app).post("/api/auth/register").send(creds)).status).toBe(409);
    expect((await request(app).post("/api/auth/register").send({ ...creds, email: "other@example.com" })).status).toBe(409);
  });
  test("login by email and by username", async () => {
    const a = await request(app).post("/api/auth/login").send({ identifier: creds.email, password: creds.password });
    expect(a.status).toBe(200);
    token = a.body.token;
    const b = await request(app).post("/api/auth/login").send({ identifier: "amr", password: creds.password });
    expect(b.status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({ identifier: "amr", password: "wrongwrong" })).status).toBe(401);
  });
  test("me, update, and auth required", async () => {
    expect((await request(app).get("/api/users/me")).status).toBe(401);
    expect((await request(app).get("/api/users/me").set("Authorization", "Bearer junk")).status).toBe(401);
    const me = await request(app).get("/api/users/me").set("Authorization", `Bearer ${token}`);
    expect(me.body.user.username).toBe("amr");
    const up = await request(app).patch("/api/users/me").set("Authorization", `Bearer ${token}`).send({ personality: "social" });
    expect(up.body.user.personality).toBe("social");
    expect((await request(app).patch("/api/users/me").set("Authorization", `Bearer ${token}`).send({ personality: "x" })).status).toBe(400);
  });
  test("unverified account can re-register", async () => {
    await request(app).post("/api/auth/register").send({ ...creds, email: "x@example.com", username: "xuser" });
    const again = await request(app).post("/api/auth/register").send({ ...creds, email: "x@example.com", username: "xuser2" });
    expect(again.status).toBe(201);
  });
  test("code expires", async () => {
    await request(app).post("/api/auth/register").send({ ...creds, email: "e@example.com", username: "euser" });
    await User.updateOne({ email: "e@example.com" }, { "verification.expiresAt": new Date(Date.now() - 1000) });
    const r = await request(app).post("/api/auth/verify").send({ email: "e@example.com", code: lastCode });
    expect(r.status).toBe(400);
  });
});

describe("places & hotels", () => {
  test("list with paging and filters", async () => {
    const all = await request(app).get("/api/places?limit=10");
    expect(all.body.total).toBe(100);
    expect(all.body.items).toHaveLength(10);
    const luxor = await request(app).get("/api/places?city=luxor");
    expect(luxor.body.items.every((p) => p.city === "Luxor")).toBe(true);
    const vibe = await request(app).get("/api/places?vibe=creative&limit=100");
    expect(vibe.body.total).toBe(25);
    expect((await request(app).get("/api/places?vibe=nope")).status).toBe(400);
    expect((await request(app).get("/api/places?search=pyramid")).body.total).toBeGreaterThan(0);
  });
  test("get one + bad id", async () => {
    const first = (await request(app).get("/api/places?limit=1")).body.items[0];
    expect((await request(app).get(`/api/places/${first._id}`)).body.place.title).toBe(first.title);
    expect((await request(app).get("/api/places/123")).status).toBe(400);
    expect((await request(app).get(`/api/places/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
    expect((await request(app).get("/api/places/cities")).body.cities.length).toBeGreaterThan(5);
  });
  test("hotels", async () => {
    const all = await request(app).get("/api/hotels");
    expect(all.body.total).toBe(10);
    expect((await request(app).get("/api/hotels?city=Luxor")).body.total).toBe(2);
    expect((await request(app).get("/api/hotels?maxPrice=100")).body.items.every((h) => h.priceMin <= 100)).toBe(true);
    expect((await request(app).get(`/api/hotels/${all.body.items[0]._id}`)).status).toBe(200);
  });
  test("seed is idempotent", async () => {
    const r = await require("../src/seed/seed")();
    expect(r).toEqual({ places: 100, hotels: 10 });
  });
});

describe("plans", () => {
  test("generate without login", async () => {
    const r = await request(app).post("/api/plans/generate").send({ city: "Luxor", days: 3, budget: "medium", interests: ["History", "Temple"] });
    expect(r.status).toBe(200);
    const p = r.body.plan;
    expect(p.itinerary).toHaveLength(3);
    expect(p.hotel.name).toBeTruthy();
    expect(p.cost.total).toBeGreaterThan(0);
    const ids = p.itinerary.flatMap((d) => d.slots.map((s) => s.place.title));
    expect(new Set(ids).size).toBe(ids.length); // no repeated place
  });
  test("budget changes hotel and cost", async () => {
    const low = (await request(app).post("/api/plans/generate").send({ city: "Cairo", days: 2, budget: "low" })).body.plan;
    const high = (await request(app).post("/api/plans/generate").send({ city: "Cairo", days: 2, budget: "high" })).body.plan;
    expect(high.cost.total).toBeGreaterThan(low.cost.total);
  });
  test("every supported city works for 1 and 4 days", async () => {
    const cities = (await request(app).get("/api/plans/cities")).body.cities;
    expect(cities.length).toBe(10);
    expect(cities.includes("Fayoum") && cities.includes("Western Desert")).toBe(true);
    for (const city of cities) for (const days of [1, 4]) {
      const r = await request(app).post("/api/plans/generate").send({ city, days });
      expect(r.status).toBe(200);
      expect(r.body.plan.itinerary.flatMap((d) => d.slots).length).toBeGreaterThan(0);
    }
  });
  test("hotel-less regions give a plan without a hotel and without accommodation cost", async () => {
    const p = (await request(app).post("/api/plans/generate").send({ city: "Western Desert", days: 2 })).body.plan;
    expect(p.hotel === null).toBe(true);
    expect(p.cost.breakdown.hotel).toBe(0);
  });
  test("days are grouped by area and a museum is never the evening stop", async () => {
    const { areaOf } = require("../src/services/areas");
    const Place = require("../src/models/Place");
    for (const city of ["Cairo", "Alexandria", "Luxor", "Hurghada"]) for (const days of [1, 2, 3, 4]) {
      const p = (await request(app).post("/api/plans/generate").send({ city, days, interests: ["History"] })).body.plan;
      for (const d of p.itinerary) {
        const places = await Place.find({ title: { $in: d.slots.map((s) => s.place.title) } });
        expect(new Set(places.map(areaOf)).size <= 2).toBe(true);
        const last = d.slots[d.slots.length - 1];
        if (d.slots.length === 3) expect(/museum/i.test(last.place.title)).toBe(false);
      }
    }
  });
  test("the same seed gives the same plan, different seeds give different plans", async () => {
    const gen = (seed) => request(app).post("/api/plans/generate").send({ city: "Luxor", days: 3, budget: "medium", interests: ["History"], seed });
    const titles = (r) => r.body.plan.itinerary.flatMap((d) => d.slots.map((s) => s.place.title)).join("|");
    const a = titles(await gen(4242));
    const b = titles(await gen(4242));
    expect(a).toBe(b);
    const seen = new Set();
    for (let seed = 1; seed <= 8; seed++) seen.add(titles(await gen(seed)));
    expect(seen.size).toBeGreaterThan(1);
  });
  test("no morning-only site or museum in the evening slot", async () => {
    const Place = require("../src/models/Place");
    for (const city of ["Cairo", "Luxor", "Aswan", "Alexandria", "Hurghada", "Sharm El Sheikh"]) {
      for (let seed = 1; seed <= 5; seed++) {
        const p = (await request(app).post("/api/plans/generate").send({ city, days: 3, seed })).body.plan;
        for (const d of p.itinerary) {
          const evening = d.slots.find((s) => s.slot === "evening");
          if (!evening) continue;
          const place = await Place.findOne({ title: evening.place.title });
          const best = String(place.bestTime || "").toLowerCase();
          const morningOnly = /morning|early|sunrise/.test(best) && !/evening|night|sunset|late afternoon/.test(best);
          expect(morningOnly).toBe(false);
          expect(/museum/i.test(place.title) || (place.tags || []).some((t) => /museum/i.test(t))).toBe(false);
        }
      }
    }
  });
  test("validation", async () => {
    expect((await request(app).post("/api/plans/generate").send({ city: "Luxor", days: 9 })).status).toBe(400);
    expect((await request(app).post("/api/plans/generate").send({ city: "Paris", days: 2 })).status).toBe(400);
  });
  test("save, list, get, delete (owner only)", async () => {
    expect((await request(app).post("/api/plans").send({ city: "Aswan", days: 2 })).status).toBe(401);
    const h = { Authorization: `Bearer ${token}` };
    const saved = await request(app).post("/api/plans").set(h).send({ city: "Aswan", days: 2, interests: ["History"] });
    expect(saved.status).toBe(201);
    const id = saved.body.plan._id;
    expect((await request(app).get("/api/plans").set(h)).body.items).toHaveLength(1);
    expect((await request(app).get(`/api/plans/${id}`).set(h)).body.plan.city).toBe("Aswan");
    // another user cannot see it
    await User.create({ email: "b@example.com", username: "bob", passwordHash: "x", verified: true });
    const bob = require("../src/services/tokens").signToken(await User.findOne({ username: "bob" }));
    expect((await request(app).get(`/api/plans/${id}`).set("Authorization", `Bearer ${bob}`)).status).toBe(404);
    expect((await request(app).delete(`/api/plans/${id}`).set("Authorization", `Bearer ${bob}`)).status).toBe(404);
    expect((await request(app).delete(`/api/plans/${id}`).set(h)).status).toBe(204);
  });
  test("an edited itinerary can be previewed, saved and updated", async () => {
    const h = { Authorization: `Bearer ${token}` };
    const Place = require("../src/models/Place");
    const generated = (await request(app).post("/api/plans/generate").send({ city: "Luxor", days: 1, seed: 7 })).body.plan;
    const all = await Place.find({ city: "Luxor" });
    const day = generated.itinerary[0];
    const chosen = day.slots.map((s) => ({ slot: s.slot, placeId: String(all.find((p) => p.title === s.place.title)._id) }));
    const used = new Set(day.slots.map((s) => s.place.title));
    const spare = all.find((p) => !used.has(p.title));
    chosen[0] = { slot: "morning", placeId: String(spare._id) };
    const payload = { city: "Luxor", days: 1, budget: "medium", hotelId: String(generated.hotel.id), itinerary: [{ slots: chosen }] };

    const preview = await request(app).post("/api/plans/preview").send(payload);
    expect(preview.status).toBe(200);
    expect(preview.body.plan.itinerary[0].slots[0].place.title).toBe(spare.title);

    const shorter = { ...payload, itinerary: [{ slots: chosen.slice(0, 1) }] };
    const cheap = (await request(app).post("/api/plans/preview").send(shorter)).body.plan;
    expect(cheap.cost.total < preview.body.plan.cost.total).toBe(true);

    const saved = await request(app).post("/api/plans").set(h).send(payload);
    expect(saved.status).toBe(201);
    expect(saved.body.plan.itinerary[0].slots[0].place.title).toBe(spare.title);
    const id = saved.body.plan._id;

    const patched = await request(app).patch(`/api/plans/${id}`).set(h).send(shorter);
    expect(patched.status).toBe(200);
    expect(patched.body.plan.itinerary[0].slots).toHaveLength(1);
    expect((await request(app).get(`/api/plans/${id}`).set(h)).body.plan.itinerary[0].slots).toHaveLength(1);

    const bob = require("../src/services/tokens").signToken(await User.findOne({ username: "bob" }));
    expect((await request(app).patch(`/api/plans/${id}`).set("Authorization", `Bearer ${bob}`).send(shorter)).status).toBe(404);
    const bad = { ...payload, itinerary: [{ slots: [{ slot: "morning", placeId: "659000000000000000000000" }] }] };
    expect((await request(app).post("/api/plans/preview").send(bad)).status).toBe(400);
    await request(app).delete(`/api/plans/${id}`).set(h);
  });
});

describe("cleanup cron", () => {
  test("needs cron header, deletes stale unverified", async () => {
    await User.create({ email: "old@example.com", username: "old", passwordHash: "x", verified: false, createdAt: new Date(Date.now() - 2 * 3600e3) });
    expect((await request(app).get("/api/cleanup-users")).status).toBe(401);
    const r = await request(app).get("/api/cleanup-users").set("x-vercel-cron", "1");
    expect(r.body.deleted).toBeGreaterThanOrEqual(1);
  });
});

describe("password reset", () => {
  const resetUser = { email: "reset@example.com", username: "resetuser", password: "password123" };

  test("a mail failure is reported, not a crash", async () => {
    const original = emailService.sendVerificationCode;
    emailService.sendVerificationCode = async () => ({ sent: false, reason: "send-failed" });
    const r = await request(app).post("/api/auth/register").send({ email: "mailfail@example.com", username: "mailfail", password: "password123" });
    expect(r.status).toBe(201);
    expect(r.body.emailSent).toBe(false);
    emailService.sendVerificationCode = original;
  });

  test("forgot sends a link, reset sets the password once", async () => {
    expect((await request(app).post("/api/auth/register").send(resetUser)).status).toBe(201);
    expect((await request(app).post("/api/auth/verify").send({ email: resetUser.email, code: lastCode })).status).toBe(200);

    let resetUrl;
    const original = emailService.sendPasswordReset;
    emailService.sendPasswordReset = async (to, url) => { resetUrl = url; return { sent: true }; };
    const asked = await request(app).post("/api/auth/forgot-password").send({ email: resetUser.email });
    expect(asked.status).toBe(200);
    expect(asked.body.emailSent).toBe(true);
    expect(!!resetUrl).toBe(true);
    const token = resetUrl.split("token=")[1];

    const wrong = await request(app).post("/api/auth/reset-password").send({ token: "f".repeat(64), password: "newpassword1" });
    expect(wrong.status).toBe(400);
    const ok = await request(app).post("/api/auth/reset-password").send({ token, password: "newpassword1" });
    expect(ok.status).toBe(200);
    expect(!!ok.body.token).toBe(true);
    expect(JSON.stringify(ok.body)).not.toMatch(/passwordHash|tokenHash|expiresAt/);

    expect((await request(app).post("/api/auth/login").send({ identifier: resetUser.email, password: resetUser.password })).status).toBe(401);
    expect((await request(app).post("/api/auth/login").send({ identifier: resetUser.email, password: "newpassword1" })).status).toBe(200);
    expect((await request(app).post("/api/auth/reset-password").send({ token, password: "another123" })).status).toBe(400);
    emailService.sendPasswordReset = original;
  });

  test("unknown email gets the same answer and no link", async () => {
    const r = await request(app).post("/api/auth/forgot-password").send({ email: "nobody@example.com" });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toMatch(/resetUrl|token/i);
  });

  test("short or missing token is a validation error", async () => {
    expect((await request(app).post("/api/auth/reset-password").send({ token: "short", password: "password123" })).status).toBe(400);
  });
});

describe("admin", () => {
  const adminCreds = { email: "admin@example.com", username: "adminuser", password: "password123" };
  let adminToken;
  let placeId;

  test("guests and normal users are refused", async () => {
    expect((await request(app).get("/api/admin/stats")).status).toBe(401);
    const r = await request(app).get("/api/admin/stats").set("Authorization", `Bearer ${token}`);
    expect(r.status).toBe(403);
    expect((await request(app).post("/api/admin/places").set("Authorization", `Bearer ${token}`).send({ title: "Nope", city: "Cairo" })).status).toBe(403);
  });

  test("an admin sees the site stats", async () => {
    expect((await request(app).post("/api/auth/register").send(adminCreds)).status).toBe(201);
    expect((await request(app).post("/api/auth/verify").send({ email: adminCreds.email, code: lastCode })).status).toBe(200);
    const login = await request(app).post("/api/auth/login").send({ identifier: adminCreds.email, password: adminCreds.password });
    adminToken = login.body.token;
    expect(login.body.user.role).toBe("user");
    await User.updateOne({ email: adminCreds.email }, { role: "admin" });
    const me = await request(app).get("/api/users/me").set("Authorization", `Bearer ${adminToken}`);
    expect(me.body.user.role).toBe("admin");
    const r = await request(app).get("/api/admin/stats").set("Authorization", `Bearer ${adminToken}`);
    expect(r.status).toBe(200);
    expect(r.body.stats.places).toBeGreaterThan(50);
    expect(r.body.stats.hotels).toBeGreaterThan(5);
    expect(r.body.stats.users).toBeGreaterThan(1);
    expect(r.body.newestUsers.length).toBeGreaterThan(0);
  });

  test("add a place with Arabic copy, see it publicly, edit and delete it", async () => {
    const created = await request(app)
      .post("/api/admin/places")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "QA Test Temple", titleAr: "معبد الاختبار", about: "A test place", aboutAr: "مكان للاختبار", city: "Luxor", rating: 4.5, tags: ["Temple"], image: "https://example.com/a.jpg" });
    expect(created.status).toBe(201);
    placeId = created.body.place._id;
    const pub = await request(app).get(`/api/places/${placeId}`);
    expect(pub.status).toBe(200);
    expect(pub.body.place.titleAr).toBe("معبد الاختبار");
    expect(pub.body.place.images[0]).toBe("https://example.com/a.jpg");
    expect((await request(app).get("/api/places").query({ search: "QA Test Temple" })).body.total).toBe(1);
    expect((await request(app).post("/api/admin/places").set("Authorization", `Bearer ${adminToken}`).send({ title: "QA Test Temple", city: "Luxor" })).status).toBe(409);
    const upd = await request(app).patch(`/api/admin/places/${placeId}`).set("Authorization", `Bearer ${adminToken}`).send({ aboutAr: "نص محدث", rating: 5 });
    expect(upd.status).toBe(200);
    expect(upd.body.place.aboutAr).toBe("نص محدث");
    expect(upd.body.place.rating).toBe(5);
    expect((await request(app).delete(`/api/admin/places/${placeId}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).get(`/api/places/${placeId}`)).status).toBe(404);
  });

  test("hotels: validation, add, edit, delete", async () => {
    expect((await request(app).post("/api/admin/hotels").set("Authorization", `Bearer ${adminToken}`).send({ name: "x" })).status).toBe(400);
    const created = await request(app)
      .post("/api/admin/hotels")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "QA Test Hotel", nameAr: "فندق الاختبار", aboutAr: "وصف الفندق", city: "Cairo", rating: 4.2, priceText: "$100 - $200" });
    expect(created.status).toBe(201);
    const id = created.body.hotel._id;
    expect((await request(app).get(`/api/hotels/${id}`)).body.hotel.nameAr).toBe("فندق الاختبار");
    const upd = await request(app).patch(`/api/admin/hotels/${id}`).set("Authorization", `Bearer ${adminToken}`).send({ rating: 4.8 });
    expect(upd.body.hotel.rating).toBe(4.8);
    expect((await request(app).delete(`/api/admin/hotels/${id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
    expect((await request(app).delete(`/api/admin/hotels/${id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(404);
  });
});

describe("admin photos", () => {
  let adminToken;
  const creds = { email: "photos@example.com", username: "photosadmin", password: "password123" };

  test("a place keeps every photo the form sends", async () => {
    expect((await request(app).post("/api/auth/register").send(creds)).status).toBe(201);
    expect((await request(app).post("/api/auth/verify").send({ email: creds.email, code: lastCode })).status).toBe(200);
    const login = await request(app).post("/api/auth/login").send({ identifier: creds.email, password: creds.password });
    adminToken = login.body.token;
    await User.updateOne({ email: creds.email }, { role: "admin" });

    const three = await request(app)
      .post("/api/admin/places")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "QA Gallery Place", city: "Luxor", images: ["https://example.com/1.jpg", "https://example.com/2.jpg", "https://example.com/3.jpg"] });
    expect(three.status).toBe(201);
    expect(three.body.place.images.length).toBe(3);
    const id = three.body.place._id;
    expect((await request(app).get(`/api/places/${id}`)).body.place.images.length).toBe(3);

    const two = await request(app).patch(`/api/admin/places/${id}`).set("Authorization", `Bearer ${adminToken}`).send({ images: ["https://example.com/a.jpg", "https://example.com/b.jpg"] });
    expect(two.body.place.images.length).toBe(2);
    expect(two.body.place.images[1]).toBe("https://example.com/b.jpg");

    const one = await request(app).patch(`/api/admin/places/${id}`).set("Authorization", `Bearer ${adminToken}`).send({ image: "https://example.com/only.jpg" });
    expect(one.body.place.images.length).toBe(1);
    expect(one.body.place.images[0]).toBe("https://example.com/only.jpg");

    const cleared = await request(app).patch(`/api/admin/places/${id}`).set("Authorization", `Bearer ${adminToken}`).send({ images: [] });
    expect(cleared.body.place.images.length).toBe(0);
    const blanks = await request(app).patch(`/api/admin/places/${id}`).set("Authorization", `Bearer ${adminToken}`).send({ images: ["https://example.com/x.jpg", ""] });
    expect(blanks.body.place.images.length).toBe(1);
    expect((await request(app).delete(`/api/admin/places/${id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
  });

  test("hotels accept a photo list too", async () => {
    const made = await request(app).post("/api/admin/hotels").set("Authorization", `Bearer ${adminToken}`).send({ name: "QA Gallery Hotel", city: "Cairo", images: ["https://example.com/h1.jpg", "https://example.com/h2.jpg"] });
    expect(made.status).toBe(201);
    expect(made.body.hotel.images.length).toBe(2);
    expect((await request(app).delete(`/api/admin/hotels/${made.body.hotel._id}`).set("Authorization", `Bearer ${adminToken}`)).status).toBe(200);
  });
});
