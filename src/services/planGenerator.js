// Rule-based trip planner. No AI: it picks places and a hotel from the database.
// To use a real AI later, replace generatePlan() with a function that returns the same shape.

const { areaOf } = require("./areas");

const BUDGET_TIERS = {
  low: { label: "low", foodTransport: 25, activity: 5 },
  medium: { label: "medium", foodTransport: 50, activity: 10 },
  high: { label: "high", foodTransport: 100, activity: 20 },
};
const SLOTS = ["morning", "afternoon", "evening"];
const EVENING_TAGS = ["nightlife", "evening", "food", "views", "seaside", "gardens"];
const FALLBACK_CITY = { Dahab: "Sharm El Sheikh" }; // Dahab has very few places of its own

const lower = (s) => String(s).toLowerCase();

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

const brief = (p) => ({ id: p._id, title: p.title, about: p.about, city: p.city, image: p.images?.[0] || null, images: (p.images || []).slice(0, 4), tags: p.tags, rating: p.rating, mapLink: p.mapLink, bestTime: p.bestTime });

/**
 * @param {{city:string, days:number, budget:"low"|"medium"|"high", interests:string[], personality?:string}} input
 * @param {{places:object[], hotels:object[]}} data places/hotels already filtered for this city
 */
function generatePlan({ city, days, budget, interests = [], personality }, { places, hotels }) {
  const tier = BUDGET_TIERS[budget];
  const ranked = places
    .map((p) => ({ p, s: scorePlace(p, interests, personality) }))
    .sort((a, b) => b.s - a.s || a.p.title.localeCompare(b.p.title))
    .map((x) => x.p);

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
  const nights = Math.max(0, days - 1);
  const placesCount = itinerary.reduce((n, d) => n + d.slots.length, 0);
  const hotelTotal = nights * nightlyPrice(hotel, budget);
  const foodTransportTotal = days * tier.foodTransport;
  const activitiesTotal = placesCount * tier.activity;
  const total = hotelTotal + foodTransportTotal + activitiesTotal;

  return {
    title: `${days}-day ${city} plan`,
    city,
    days,
    budget,
    interests,
    hotel: hotel && {
      id: hotel._id, name: hotel.name, about: hotel.about, location: hotel.location, image: hotel.images?.[0] || null,
      images: (hotel.images || []).slice(0, 4), rating: hotel.rating, priceText: hotel.priceText, nightlyUsed: nightlyPrice(hotel, budget), mapLink: hotel.mapLink,
    },
    itinerary,
    cost: {
      currency: "USD",
      note: hotel
        ? "Rough estimate only. Hotel uses the listed price range, food/transport and ticket costs are flat guesses per budget level."
        : "Rough estimate only. No hotel is listed for this area, so the cost has no accommodation. Food/transport and ticket costs are flat guesses per budget level.",
      perDay: Math.round(total / days),
      breakdown: { hotel: hotelTotal, foodAndTransport: foodTransportTotal, activities: activitiesTotal },
      total,
    },
  };
}

const isMuseum = (p) => /museum/i.test(p.title) || (p.tags || []).some((t) => /museum/i.test(t));

// Take the best remaining place, then fill the day with places from the same area first.
function pickDay(pool, perDay) {
  if (!pool.length) return [];
  const first = pool.shift();
  const chosen = [first];
  const area = areaOf(first);
  for (let i = 0; i < pool.length && chosen.length < perDay; ) {
    if (areaOf(pool[i]) === area) chosen.push(...pool.splice(i, 1));
    else i++;
  }
  // Still short: continue with the area of the next best place, so a day touches at most two areas.
  if (chosen.length < perDay && pool.length) {
    const next = pool.shift();
    chosen.push(next);
    const area2 = areaOf(next);
    for (let i = 0; i < pool.length && chosen.length < perDay; ) {
      if (areaOf(pool[i]) === area2) chosen.push(...pool.splice(i, 1));
      else i++;
    }
  }
  return chosen;
}

// Outdoor sites in the morning, museums in the afternoon, an evening-friendly non-museum last.
// A museum is never the evening stop: if every stop is a museum, the extra one goes back to the pool.
function orderDay(chosen, pool) {
  const list = [...chosen];
  if (list.length === 3) {
    const candidates = list.filter((p) => !isMuseum(p));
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
  return place.tags.some((t) => EVENING_TAGS.includes(lower(t))) ? 1 : 0;
}

module.exports = { generatePlan, BUDGET_TIERS, FALLBACK_CITY };
