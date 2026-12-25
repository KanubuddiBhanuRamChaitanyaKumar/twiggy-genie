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
 * Centralized mapping from normalized lowercase base dish names to verified,
 * dedicated local dish photographs. Dishes without an exact verified photo are
 * deliberately left unmapped so the UI uses its existing no-photo fallback
 * instead of showing a misleading generic cuisine banner.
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
  "gulab jamun": {
    src: "/images/dishes/gulab-jamun.jpg",
    alt: "Warm golden-brown Gulab Jamun soaked in cardamom-saffron sugar syrup with slivered pistachios and rose petals in a hammered copper bowl",
  },
  "hyderabadi chicken biryani": {
    src: "/images/dishes/hyderabadi-chicken-biryani.jpg",
    alt: "Steaming Hyderabadi Chicken Biryani with saffron basmati rice, spiced chicken, caramelized onions, and mint in a copper handi beside raita",
  },
  "idli sambar": {
    src: "/images/dishes/idli-sambar.jpg",
    alt: "Three fluffy steamed Idli rice cakes on a banana leaf with steaming vegetable sambar and tempered coconut chutney",
  },
  "jeera rice": {
    src: "/images/dishes/jeera-rice.jpg",
    alt: "Fluffy long-grain basmati Jeera Rice tempered with roasted cumin seeds and coriander",
  },
  "kadai paneer": {
    src: "/images/dishes/kadai-paneer.jpg",
    alt: "Golden seared Kadai Paneer tossed with bell peppers, caramelized onions, ginger juliennes, and coriander in a hammered copper kadai",
  },
  "kung pao chicken": {
    src: "/images/dishes/kung-pao-chicken.jpg",
    alt: "Glossy Kung Pao Chicken stir-fry with roasted peanuts, dried red chillies, and bell peppers",
  },
  "lemon rice": {
    src: "/images/dishes/lemon-rice.jpg",
    alt: "Golden South Indian Lemon Rice tempered with mustard seeds, peanuts, curry leaves, and lime",
  },
  "masala dosa": {
    src: "/images/dishes/masala-dosa.jpg",
    alt: "Crispy golden Masala Dosa filled with spiced potato masala on a banana leaf with sambar, coconut chutney, and tomato chutney",
  },
  "medu vada": {
    src: "/images/dishes/medu-vada.jpg",
    alt: "Three crispy golden-brown Medu Vada lentil fritters on a banana leaf with drumstick sambar and tempered coconut chutney",
  },
  "millet khichdi": {
    src: "/images/dishes/millet-khichdi.jpg",
    alt: "Wholesome golden Millet Khichdi with moong dal, carrots, peas, ghee, and cumin tempering",
  },
  "mutton biryani": {
    src: "/images/dishes/mutton-biryani.jpg",
    alt: "Aromatic Mutton Biryani with slow-braised mutton pieces, saffron rice, and caramelized onions",
  },
  "mysore masala dosa": {
    src: "/images/dishes/mysore-masala-dosa.jpg",
    alt: "Crispy Mysore Masala Dosa lined with spicy red garlic chutney and filled with potato masala on a banana leaf with sambar and coconut chutney",
  },
  "paneer biryani": {
    src: "/images/dishes/paneer-biryani.jpg",
    alt: "Fragrant Paneer Biryani with seared paneer cubes, saffron rice, cashews, and mint beside raita",
  },
  "paneer butter masala": {
    src: "/images/dishes/paneer-butter-masala.jpg",
    alt: "Rich velvety Paneer Butter Masala with golden paneer cubes, cream swirl, kasuri methi, and coriander in a hammered copper handi",
  },
  "paneer tikka salad": {
    src: "/images/dishes/paneer-tikka-salad.jpg",
    alt: "Char-grilled Paneer Tikka Salad over mixed greens, cherry tomatoes, cucumber ribbons, red onion, pomegranate seeds, and mint-yogurt dressing",
  },
  "pani puri": {
    src: "/images/dishes/pani-puri.jpg",
    alt: "Crisp golden Pani Puri filled with spiced potato and chickpeas alongside green mint pani, sweet tamarind chutney, and chopped red onions",
  },
  "pav bhaji": {
    src: "/images/dishes/pav-bhaji.jpg",
    alt: "Mumbai-style Pav Bhaji with buttered orange-red vegetable mash, toasted pav rolls, chopped red onions, and lemon wedge",
  },
  "peanut chikki": {
    src: "/images/dishes/peanut-chikki.jpg",
    alt: "Golden brittle squares of roasted Peanut Chikki set in caramelized jaggery syrup",
  },
  "prawn curry": {
    src: "/images/dishes/prawn-curry.jpg",
    alt: "Spiced coastal Prawn Curry with succulent prawns simmered in a rich tomato-red gravy garnished with fresh coriander in a hammered copper bowl",
  },
  "quinoa salad": {
    src: "/images/dishes/quinoa-salad.jpg",
    alt: "Fresh Quinoa Salad tossed with cherry tomatoes, diced cucumber, red and yellow bell peppers, and herbs in a matte dark bowl",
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
  "veg hakka noodles": {
    src: "/images/dishes/veg-hakka-noodles.jpg",
    alt: "Stir-fried Veg Hakka Noodles tossed with julienned carrots, green bell peppers, cabbage, and spring onions",
  },
  "veg manchurian": {
    src: "/images/dishes/veg-manchurian.jpg",
    alt: "Glossy Veg Manchurian vegetable dumplings simmered in a savory dark chilli-garlic sauce garnished with chopped spring onions",
  },
  "veg thali": {
    src: "/images/dishes/veg-thali.jpg",
    alt: "North Indian Veg Thali on a stainless steel plate with soft chapati, steamed rice, dal, sabzi, raita, kachumber salad, and gulab jamun",
  },
  "veg thali (coastal)": {
    src: "/images/dishes/veg-thali-coastal.jpg",
    alt: "South Indian Coastal Vegetarian Thali served on a banana leaf with steamed rice, sambar, avial, rasam, curd, thoran, papads, and pickle",
  },
};

/**
 * Resolves a dish name (including `(Combo)`, `(Large)`, `(Regular)`, `(Special)`
 * variants) to its verified dedicated local photograph, or null when no exact
 * photo exists yet.
 */
export function getDishImage(dishName: string | null | undefined): DishImageEntry | null {
  if (!dishName) {
    return null;
  }
  const normalized = getBaseDishName(dishName).toLowerCase();
  return DISH_IMAGE_MAP[normalized] ?? null;
}
