// Rule-based trip planner. No AI: it picks places and a hotel from the database.
// To use a real AI later, replace generatePlan() with a function that returns the same shape.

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
    const chosen = pool.splice(0, perDay);
    // put an evening-friendly place last when there is one
    chosen.sort((a, b) => eveningScore(a) - eveningScore(b));
    itinerary.push({
      day: d,
      slots: chosen.map((place, i) => ({ slot: SLOTS[Math.min(i, SLOTS.length - 1)], place: brief(place) })),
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
      note: "Rough estimate only. Hotel uses the listed price range, food/transport and ticket costs are flat guesses per budget level.",
      perDay: Math.round(total / days),
      breakdown: { hotel: hotelTotal, foodAndTransport: foodTransportTotal, activities: activitiesTotal },
      total,
    },
  };
}

function eveningScore(place) {
  return place.tags.some((t) => EVENING_TAGS.includes(lower(t))) ? 1 : 0;
}

module.exports = { generatePlan, BUDGET_TIERS, FALLBACK_CITY };
