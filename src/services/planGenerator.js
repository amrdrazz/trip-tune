// Rule-based trip planner. No AI: it picks places and a hotel from the database.
// To use a real AI later, replace generatePlan() with a function that returns the same shape.

const { areaOf } = require("./areas");

const BUDGET_TIERS = {
  low: { label: "low", foodTransport: 25, activity: 5 },
  medium: { label: "medium", foodTransport: 50, activity: 10 },
  high: { label: "high", foodTransport: 100, activity: 20 },
};
const SLOTS = ["morning", "afternoon", "evening"];
const EVENING_TAGS = ["nightlife", "evening", "sunset", "food", "views", "seaside", "gardens", "market", "promenade", "sailing"];
// A site that only works early (tombs, temples in the heat) must never land in the evening slot.
const MORNING_ONLY = /morning|early|sunrise/i;
const EVENING_HINT = /evening|night|sunset|late afternoon/i;
// Places whose scores are within this gap of each other are treated as equally good and shuffled.
const TIER_GAP = 1.5;
const FALLBACK_CITY = { Dahab: "Sharm El Sheikh" }; // Dahab has very few places of its own

const lower = (s) => String(s).toLowerCase();

// Small seeded PRNG (mulberry32). Same seed gives the same plan, a new seed gives a new one.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Keep the ranking honest but vary the order inside a tier of near-equal places,
// so two generations for the same trip are not the same list every time.
function shuffleByTier(scored, rand) {
  const out = [];
  let i = 0;
  while (i < scored.length) {
    let j = i + 1;
    while (j < scored.length && scored[i].s - scored[j].s <= TIER_GAP) j++;
    out.push(...shuffle(scored.slice(i, j), rand));
    i = j;
  }
  return out;
}

function scorePlace(place, interests, personality) {
  const tags = place.tags.map(lower);
  let score = (place.rating || 4) / 5; // small tie-breaker
  for (const interest of interests) {
    const i = lower(interest);
    if (tags.some((t) => t.includes(i) || i.includes(t))) score += 3;
    else if (lower(place.about || "").includes(i)) score += 1;
  }
  if (personality && place.vibe === personality) score += 1.5;
  return score;
}

function pickHotel(hotels, budget) {
  if (!hotels.length) return null;
  const sorted = [...hotels].sort((a, b) => a.priceMin - b.priceMin);
  if (budget === "low") return sorted[0];
  if (budget === "high") return sorted[sorted.length - 1];
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

function nightlyPrice(hotel, budget) {
  if (!hotel) return 0;
  if (budget === "low") return hotel.priceMin;
  if (budget === "high") return hotel.priceMax;
  return Math.round((hotel.priceMin + hotel.priceMax) / 2);
}

const hotelSnapshot = (hotel, budget) => hotel && {
  id: hotel._id, name: hotel.name, about: hotel.about, location: hotel.location, image: hotel.images?.[0] || null,
  images: (hotel.images || []).slice(0, 4), rating: hotel.rating, priceText: hotel.priceText, nightlyUsed: nightlyPrice(hotel, budget), mapLink: hotel.mapLink,
};

const COST_NOTE = {
  withHotel: "Rough estimate only. Hotel uses the listed price range, food/transport and ticket costs are flat guesses per budget level.",
  withoutHotel: "Rough estimate only. No hotel is listed for this area, so the cost has no accommodation. Food/transport and ticket costs are flat guesses per budget level.",
};

// One place to price a plan, so a generated plan and an edited one are counted the same way.
function priceOf({ days, budget, hotel, placesCount }) {
  const tier = BUDGET_TIERS[budget] || BUDGET_TIERS.medium;
  const nights = Math.max(0, days - 1);
  const hotelTotal = nights * nightlyPrice(hotel, budget);
  const foodTransportTotal = days * tier.foodTransport;
  const activitiesTotal = placesCount * tier.activity;
  const total = hotelTotal + foodTransportTotal + activitiesTotal;
  return {
    currency: "USD",
    note: hotel ? COST_NOTE.withHotel : COST_NOTE.withoutHotel,
    perDay: Math.round(total / Math.max(1, days)),
    breakdown: { hotel: hotelTotal, foodAndTransport: foodTransportTotal, activities: activitiesTotal },
    total,
  };
}

const brief = (p) => ({ id: p._id, title: p.title, about: p.about, city: p.city, image: p.images?.[0] || null, images: (p.images || []).slice(0, 4), tags: p.tags, rating: p.rating, mapLink: p.mapLink, bestTime: p.bestTime });

/**
 * @param {{city:string, days:number, budget:"low"|"medium"|"high", interests:string[], personality?:string, seed?:number}} input seed makes the variation reproducible
 * @param {{places:object[], hotels:object[]}} data places/hotels already filtered for this city
 */
function generatePlan({ city, days, budget, interests = [], personality, seed }, { places, hotels }) {
  const tier = BUDGET_TIERS[budget];
  const rand = mulberry32(Number.isFinite(seed) ? Math.floor(seed) : Math.floor(Math.random() * 2 ** 31));
  const scored = places
    .map((p) => ({ p, s: scorePlace(p, interests, personality) }))
    .sort((a, b) => b.s - a.s || a.p.title.localeCompare(b.p.title));
  const ranked = shuffleByTier(scored, rand).map((x) => x.p);

  const perDay = Math.min(SLOTS.length, Math.max(1, Math.floor(ranked.length / days)) || 1);
  const pool = [...ranked];
  const itinerary = [];
  for (let d = 1; d <= days; d++) {
    const chosen = pickDay(pool, perDay);
    const ordered = orderDay(chosen, pool);
    itinerary.push({
      day: d,
      area: [...new Set(ordered.map(areaOf))].join(" + "),
      slots: ordered.map((place, i) => ({ slot: SLOTS[Math.min(i, SLOTS.length - 1)], place: brief(place) })),
    });
  }

  const hotel = pickHotel(hotels, budget);
  const placesCount = itinerary.reduce((n, d) => n + d.slots.length, 0);

  return {
    title: `${days}-day ${city} plan`,
    city,
    days,
    budget,
    interests,
    hotel: hotelSnapshot(hotel, budget),
    itinerary,
    cost: priceOf({ days, budget, hotel, placesCount }),
  };
}

/**
 * Build a plan from an itinerary the user edited by hand: the same shape generatePlan returns,
 * so the page and the saved plan do not care which one produced them.
 * @param {{city:string, days:number, budget:string, interests?:string[]}} input
 * @param {{daysPlaces:Array<Array<{slot:string, place:object}>>, hotel?:object|null}} data
 */
function buildFromSelection(input, { daysPlaces, hotel = null }) {
  const itinerary = daysPlaces.map((slots, i) => ({
    day: i + 1,
    area: [...new Set(slots.map((s) => areaOf(s.place)))].join(" + "),
    slots: slots.map((s) => ({ slot: s.slot, place: brief(s.place) })),
  }));
  const placesCount = itinerary.reduce((n, d) => n + d.slots.length, 0);
  return {
    title: `${input.days}-day ${input.city} plan`,
    city: input.city,
    days: input.days,
    budget: input.budget,
    interests: input.interests || [],
    hotel: hotelSnapshot(hotel, input.budget),
    itinerary,
    cost: priceOf({ days: input.days, budget: input.budget, hotel, placesCount }),
  };
}

const isMuseum = (p) => /museum/i.test(p.title) || (p.tags || []).some((t) => /museum/i.test(t));

// Take an evening-friendly place for the last slot first (so the day never ends at a tomb or a museum),
// then the best remaining place, then fill the day from the same area.
function pickDay(pool, perDay) {
  if (!pool.length) return [];
  const evening = perDay >= 3 ? takeEvening(pool) : null;
  const first = pool.shift();
  const chosen = evening ? [evening, first] : [first];
  const areas = new Set(chosen.map(areaOf));
  for (let i = 0; i < pool.length && chosen.length < perDay; ) {
    if (areas.has(areaOf(pool[i]))) chosen.push(...pool.splice(i, 1));
    else i++;
  }
  // Still short: continue with the area of the next best place, so a day touches at most two areas.
  if (chosen.length < perDay && pool.length && areas.size < 2) {
    const next = pool.shift();
    chosen.push(next);
    areas.add(areaOf(next));
    for (let i = 0; i < pool.length && chosen.length < perDay; ) {
      if (areas.has(areaOf(pool[i]))) chosen.push(...pool.splice(i, 1));
      else i++;
    }
  }
  return chosen;
}

// The best place left for an evening, preferring one that really suits the night and the area of the best
// remaining place. A neutral non-museum is acceptable; a museum or a morning-only site never is.
function takeEvening(pool) {
  const anchorArea = pool.length ? areaOf(pool[0]) : null;
  let best = -1;
  let bestScore = -Infinity;
  for (let i = 0; i < pool.length; i++) {
    if (!eveningOk(pool[i])) continue;
    const score = eveningScore(pool[i]) + (areaOf(pool[i]) === anchorArea ? 1 : 0);
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best === -1 ? null : pool.splice(best, 1)[0];
}

// Outdoor sites in the morning, museums in the afternoon, an evening-friendly non-museum last.
// A museum is never the evening stop, and neither is a site that only works early (tombs, desert hikes):
// if nothing in the day fits the evening, the extra stop goes back to the pool instead.
function orderDay(chosen, pool) {
  const list = [...chosen];
  if (list.length === 3) {
    const candidates = list.filter(eveningOk);
    if (!candidates.length) {
      pool.unshift(list.pop());
    } else {
      const evening = candidates.sort((a, b) => eveningScore(b) - eveningScore(a))[0];
      list.splice(list.indexOf(evening), 1);
      list.sort((a, b) => Number(isMuseum(a)) - Number(isMuseum(b)));
      list.push(evening);
    }
  } else {
    list.sort((a, b) => Number(isMuseum(a)) - Number(isMuseum(b)));
  }
  return list;
}

function eveningScore(place) {
  const tags = (place.tags || []).map(lower);
  const best = lower(place.bestTime || "");
  let score = 0;
  if (tags.some((t) => EVENING_TAGS.includes(t))) score += 2;
  if (EVENING_HINT.test(best)) score += 2;
  if (MORNING_ONLY.test(best) && !EVENING_HINT.test(best)) score -= 3;
  return score;
}

// A site that only works early (tombs, temples before the heat, desert hikes) is never an evening stop.
const morningOnly = (place) => {
  const best = lower(place.bestTime || "");
  return MORNING_ONLY.test(best) && !EVENING_HINT.test(best);
};

// Anything that can be visited at night at all: not a museum, not morning-only.
const eveningOk = (place) => !isMuseum(place) && !morningOnly(place);

module.exports = { generatePlan, buildFromSelection, priceOf, BUDGET_TIERS, FALLBACK_CITY, eveningScore };
