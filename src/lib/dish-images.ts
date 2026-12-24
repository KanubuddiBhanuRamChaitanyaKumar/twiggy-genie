export interface DishImageEntry {
  src: string;
  alt: string;
  /** CSS object-position value to center the exact dish inside multi-dish spreads. */
  objectPosition?: string;
  /** Optional CSS zoom factor (used with transformOrigin to exclude adjacent dishes). */
  scale?: number;
  /** Optional CSS transform-origin paired with scale. */
  transformOrigin?: string;
}

const VARIANT_SUFFIX_RE = /\s*\((Combo|Large|Regular|Special)\)\s*$/i;

/**
 * Strips portion/variant suffixes (`(Combo)`, `(Large)`, `(Regular)`, `(Special)`)
 * so all 5 variants of a dish share the exact same verified photograph.
 */
export function getBaseDishName(dishName: string): string {
  return dishName.replace(VARIANT_SUFFIX_RE, "").trim();
}

/**
 * Centralized mapping from normalized lowercase base dish names to verified local
 * photographs. All 46/46 base dishes are mapped (32 dedicated 480x480 dish images
 * and 14 reused local cuisine/restaurant banners pending quota reset for
 * dedicated replacements).
 */
export const DISH_IMAGE_MAP: Readonly<Record<string, DishImageEntry>> = {
  "aloo paratha": {
    src: "/images/dishes/aloo-paratha.jpg",
    alt: "Golden pan-roasted Aloo Paratha topped with melting butter alongside dahi and mango pickle",
  },
  "bhel puri": {
    src: "/images/dishes/bhel-puri.jpg",
    alt: "Crisp Bhel Puri tossed with puffed rice, sev, onions, tomatoes, pomegranate, and chutneys",
  },
  "butter chicken": {
    src: "/images/dishes/butter-chicken.jpg",
    alt: "Creamy Butter Chicken simmered in tomato-butter gravy in a copper handi",
  },
  "chettinad chicken": {
    src: "/images/dishes/chettinad-chicken.jpg",
    alt: "Aromatic Chettinad Chicken curry simmered with roasted red spices and curry leaves",
  },
  "chicken kathi roll": {
    src: "/images/dishes/chicken-kathi-roll.jpg",
    alt: "Flaky paratha Chicken Kathi Roll filled with spiced chicken tikka, onions, and mint chutney",
  },
  "chilli paneer": {
    src: "/images/dishes/chilli-paneer.jpg",
    alt: "Glossy Indo-Chinese Chilli Paneer tossed with bell peppers, onions, and spring onions",
  },
  "chocolate brownie": {
    src: "/images/dishes/chocolate-brownie.jpg",
    alt: "Warm fudgy dark Chocolate Brownie drizzled with melted chocolate and toasted walnuts",
  },
  "chole bhature": {
    src: "/images/dishes/chole-bhature.jpg",
    alt: "Puffed golden Bhaturas served with spiced Punjabi Chole, ginger juliennes, and pickled onions",
  },
  "crab masala": {
    src: "/images/dishes/crab-masala.jpg",
    alt: "Coastal Crab Masala simmered in rich red onion-coconut gravy with curry leaves",
  },
  "dabeli": {
    src: "/images/dishes/dabeli.jpg",
    alt: "Golden butter-toasted Kutchi Dabeli stuffed with spiced potato, peanuts, sev, and pomegranate",
  },
  "dal makhani": {
    src: "/images/dishes/dal-makhani.jpg",
    alt: "Slow-simmered velvety Dal Makhani topped with fresh cream in a copper bowl",
  },
  "egg biryani": {
    src: "/images/dishes/egg-biryani.jpg",
    alt: "Fragrant saffron basmati Egg Biryani with spiced roasted boiled eggs and fried onions in a clay handi",
  },
  "egg fried rice": {
    src: "/images/dishes/egg-fried-rice.jpg",
    alt: "Wok-tossed Egg Fried Rice with golden scrambled egg ribbons, carrots, and spring onions",
  },
  "fish fry": {
    src: "/images/dishes/fish-fry.jpg",
    alt: "Crisp spiced coastal Fish Fry steaks garnished with curry leaves, onion rings, and lime",
  },
  "fruit custard": {
    src: "/images/dishes/fruit-custard.jpg",
    alt: "Chilled vanilla Fruit Custard topped with mango, banana, grapes, strawberry, and pomegranate",
  },
  "grilled chicken bowl": {
    src: "/images/dishes/grilled-chicken-bowl.jpg",
    alt: "Healthy Grilled Chicken Bowl with charred sliced chicken, quinoa, vegetables, and mint dressing",
  },
  "jeera rice": {
    src: "/images/dishes/jeera-rice.jpg",
    alt: "Fluffy long-grain basmati Jeera Rice tempered with roasted cumin seeds and coriander",
  },
  "kung pao chicken": {
    src: "/images/dishes/kung-pao-chicken.jpg",
    alt: "Glossy Kung Pao Chicken stir-fry with roasted peanuts, dried red chillies, and bell peppers",
  },
  "lemon rice": {
    src: "/images/dishes/lemon-rice.jpg",
    alt: "Golden South Indian Lemon Rice tempered with mustard seeds, peanuts, curry leaves, and lime",
  },
  "millet khichdi": {
    src: "/images/dishes/millet-khichdi.jpg",
    alt: "Wholesome golden Millet Khichdi with moong dal, carrots, peas, ghee, and cumin tempering",
  },
  "mutton biryani": {
    src: "/images/dishes/mutton-biryani.jpg",
    alt: "Aromatic Mutton Biryani with slow-braised mutton pieces, saffron rice, and caramelized onions",
  },
  "paneer biryani": {
    src: "/images/dishes/paneer-biryani.jpg",
    alt: "Fragrant Paneer Biryani with seared paneer cubes, saffron rice, cashews, and mint beside raita",
  },
  "pav bhaji": {
    src: "/images/dishes/pav-bhaji.jpg",
    alt: "Mumbai-style Pav Bhaji with buttered orange-red vegetable mash, toasted pav rolls, chopped red onions, and lemon wedge",
  },
  "peanut chikki": {
    src: "/images/dishes/peanut-chikki.jpg",
    alt: "Golden brittle squares of roasted Peanut Chikki set in caramelized jaggery syrup",
  },
  "rasmalai": {
    src: "/images/dishes/rasmalai.jpg",
    alt: "Soft white chhena Rasmalai patties soaked in saffron rabri milk garnished with pistachios and rose petals",
  },
  "rava upma": {
    src: "/images/dishes/rava-upma.jpg",
    alt: "Fluffy South Indian Rava Upma studded with roasted cashews, peas, carrots, and curry leaves beside coconut chutney",
  },
  "rogan josh": {
    src: "/images/dishes/rogan-josh.jpg",
    alt: "Kashmiri Rogan Josh with slow-braised bone-in lamb in a rich crimson spiced gravy topped with ginger juliennes",
  },
  "schezwan fried rice": {
    src: "/images/dishes/schezwan-fried-rice.jpg",
    alt: "Vegetarian Indo-Chinese Schezwan Fried Rice tossed with bell peppers, carrots, cabbage, garlic, and spring onions",
  },
  "sprouts chaat": {
    src: "/images/dishes/sprouts-chaat.jpg",
    alt: "Fresh green moong Sprouts Chaat tossed with tomato, cucumber, onion, pomegranate, coriander, and lemon",
  },
  "vada pav": {
    src: "/images/dishes/vada-pav.jpg",
    alt: "Mumbai Vada Pav buns stuffed with golden potato vadas, green mint chutney, red garlic chutney, and fried green chillies",
  },
  "veg dum biryani": {
    src: "/images/dishes/veg-dum-biryani.jpg",
    alt: "Vegetarian Hyderabadi Veg Dum Biryani with saffron basmati rice, mixed vegetables, cashews, and fried onions beside raita",
  },
  "veg thali (coastal)": {
    src: "/images/dishes/veg-thali-coastal.jpg",
    alt: "South Indian Coastal Vegetarian Thali served on a banana leaf with steamed rice, sambar, avial, rasam, curd, thoran, papads, and pickle",
  },
  "masala dosa": {
    src: "/images/discover/cuisines/south-indian.jpg",
    alt: "Crispy golden Masala Dosa with coconut chutney, tomato chutney, and sambar on a banana leaf",
    objectPosition: "50% 50%",
  },
  "mysore masala dosa": {
    src: "/images/discover/cuisines/south-indian.jpg",
    alt: "Golden Mysore Masala Dosa served with red chutney, coconut chutney, and sambar",
    objectPosition: "50% 50%",
  },
  "idli sambar": {
    src: "/images/restaurants/south-indian-2.jpg",
    alt: "Steamed fluffy white idlis served with aromatic sambar and chutneys on a banana leaf",
    objectPosition: "30% 50%",
  },
  "medu vada": {
    src: "/images/restaurants/south-indian-2.jpg",
    alt: "Golden crispy medu vadas served with sambar and coconut chutney on a banana leaf",
    objectPosition: "62% 55%",
  },
  "paneer butter masala": {
    src: "/images/discover/cuisines/north-indian.jpg",
    alt: "Creamy Paneer Butter Masala in a hammered copper kadai with garlic naan",
    objectPosition: "28% 48%",
  },
  "kadai paneer": {
    src: "/images/discover/cuisines/north-indian.jpg",
    alt: "Spiced Kadai Paneer served in a copper handi with fresh coriander",
    objectPosition: "28% 48%",
  },
  "hyderabadi chicken biryani": {
    src: "/images/discover/cuisines/biryani.jpg",
    alt: "Aromatic Hyderabadi Chicken Biryani with saffron rice, fried onions, mint, and raita",
    objectPosition: "38% 52%",
  },
  "veg hakka noodles": {
    src: "/images/discover/cuisines/chinese.jpg",
    alt: "Wok-tossed Veg Hakka Noodles with crisp bell peppers and spring onions",
    objectPosition: "28% 54%",
  },
  "veg manchurian": {
    src: "/images/restaurants/chinese-2.jpg",
    alt: "Crispy Veg Manchurian glazed in dark garlic sauce with spring onions and sesame",
    objectPosition: "100% 0%",
    scale: 1.22,
    transformOrigin: "100% 15%",
  },
  "pani puri": {
    src: "/images/discover/cuisines/street-food.jpg",
    alt: "Stuffed crispy puris topped with chutneys, sev, and pomegranate alongside tamarind and mint sauces",
    objectPosition: "50% 50%",
  },
  "quinoa salad": {
    src: "/images/discover/cuisines/healthy.jpg",
    alt: "Fresh quinoa bowl with avocado, cucumber, cherry tomatoes, chickpeas, greens, and mint dressing",
    objectPosition: "50% 50%",
  },
  "paneer tikka salad": {
    src: "/images/discover/cuisines/healthy.jpg",
    alt: "Charred paneer tikka cubes over quinoa, roasted chickpeas, cucumber, and fresh herb dressing",
    objectPosition: "32% 62%",
  },
  "prawn curry": {
    src: "/images/discover/cuisines/seafood.jpg",
    alt: "Coastal prawn curry simmered with curry leaves in a terracotta pot beside steamed rice",
    objectPosition: "52% 52%",
  },
  "gulab jamun": {
    src: "/images/discover/cuisines/desserts.jpg",
    alt: "Warm golden gulab jamun soaked in saffron syrup topped with crushed pistachios and rose petals",
    objectPosition: "50% 50%",
  },
};

/**
 * Resolves a dish name (including `(Combo)`, `(Large)`, `(Regular)`, `(Special)`
 * variants) to its verified local photograph, or null when no accurate photo exists yet.
 */
export function getDishImage(dishName: string | null | undefined): DishImageEntry | null {
  if (!dishName) {
    return null;
  }
  const normalized = getBaseDishName(dishName).toLowerCase();
  return DISH_IMAGE_MAP[normalized] ?? null;
}
