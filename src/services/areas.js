// Rough "area" of each place, used to group a day's stops so the day does not zigzag across a city.
// Places not listed here fall back to their own city name (one area).
const GROUPS = {
  // Cairo and Giza
  "Giza Plateau": ["Pyramids of Giza", "Great Sphinx of Giza", "Grand Egyptian Museum"],
  "Memphis and Saqqara": ["Saqqara", "Dahshur", "Memphis"],
  "Islamic Cairo": ["Al-Muizz Street", "Sultan Hassan Mosque", "Citadel of Saladin", "Khan El-Khalili", "Gayer-Anderson Museum", "Al-Azhar Park"],
  "Old Cairo": ["The Hanging Church", "National Museum of Egyptian Civilization"],
  "Downtown and Gezira": ["Egyptian Museum in Tahrir", "Tahrir Square", "Cairo Opera House", "Cairo Tower", "Zamalek", "Manial Palace"],
  "Heliopolis": ["Baron Empain Palace"],
  "Maadi": ["Wadi Degla"],
  "Bahariya": ["Bahariya Oasis", "Black Desert"],
  // Luxor
  "Luxor East Bank": ["Karnak Temple", "Luxor Temple", "Luxor Museum", "Nile Felucca Sailing"],
  "Luxor West Bank": ["Temple of Hatshepsut", "Valley of the Kings", "Valley of the Queens", "Ramesseum", "Medinet Habu", "Colossi of Memnon"],
  // Aswan
  "Aswan city": ["Aswan High Dam", "Philae Temple", "Nubian Museum", "Unfinished Obelisk", "Lake Nasser"],
  "Edfu and Kom Ombo": ["Edfu Temple", "Kom Ombo Temple"],
  // Alexandria
  "Alexandria center": ["Bibliotheca Alexandrina", "Citadel of Qaitbay", "Alexandria Corniche", "Kom el-Dikka", "Stanley Bridge"],
  "Karmouz": ["Pompey's Pillar", "Catacombs of Kom El Shoqafa"],
  // Red Sea
  "Hurghada coast": ["Hurghada", "Giftun Islands", "Makadi Bay", "Sahl Hasheesh", "Soma Bay", "El Gouna", "Safaga"],
  "Marsa Alam and south": ["Marsa Alam", "Abu Dabbab", "Wadi El Gemal National Park", "Elba National Park"],
  // Sinai
  "Sharm coast": ["Sharm El Sheikh", "Naama Bay", "Ras Mohammed National Park", "Nabq Protected Area", "SS Thistlegorm", "Tiran Island"],
  "Dahab and Nuweiba": ["Dahab", "Blue Hole Dahab", "Nuweiba", "Colored Canyon", "Ras Abu Galum", "Taba"],
  "Saint Catherine": ["Saint Catherine's Monastery", "Mount Catherine", "Mount Sinai"],
  // Siwa and the north coast
  "Siwa town": ["Siwa Oasis", "Shali Fortress"],
  "North coast": ["Marsa Matruh", "El Alamein"],
  // Fayoum
  "Lake Qarun": ["Lake Qarun", "Tunis Village"],
  "Wadi El Rayan area": ["Wadi El Rayan", "Wadi El Hitan"],
  // Western Desert
  "New Valley oases": ["Kharga Oasis", "Dakhla Oasis", "Farafra Oasis", "White Desert National Park"],
  "Deep desert": ["Gilf Kebir", "Cave of Swimmers", "Great Sand Sea"],
};

const BY_TITLE = new Map();
for (const [area, titles] of Object.entries(GROUPS)) for (const t of titles) BY_TITLE.set(t, area);

const areaOf = (place) => BY_TITLE.get(place.title) || place.city || "other";

// Regions that have places but no hotel of their own. They can still get a plan (without a hotel).
const REGIONS = {
  Fayoum: (p) => p.city === "Fayoum",
  "Western Desert": (p) => /New Valley|Western Desert/i.test(p.location || ""),
};

module.exports = { areaOf, REGIONS };
