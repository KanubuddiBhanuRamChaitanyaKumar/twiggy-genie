export interface RestaurantImageEntry {
  src: string;
  alt: string;
}

/**
 * Verified ID-based restaurant food photography (120 of 120 verified).
 * Generic cuisine and hero banners must never be assigned to named restaurants;
 * unknown restaurant IDs fall back to the existing tonal icon placeholder.
 */
export const RESTAURANT_IMAGE_MAP: Readonly<Record<string, RestaurantImageEntry>> = {
  R001: {
    src: "/images/restaurants/R001.jpg",
    alt: "Chaat Hub 1 — crispy golden South Indian dosa served with coconut chutney and sambar on a banana leaf",
  },
  R002: {
    src: "/images/restaurants/R002.jpg",
    alt: "Dosa Express 2 — fluffy steamed idli and crispy golden vada with sambar and coconut chutney on a banana leaf",
  },
  R003: {
    src: "/images/restaurants/R003.jpg",
    alt: "Royal Point 3 — Indo-Chinese chilli paneer with bell peppers alongside stir-fried veg noodles",
  },
  R004: {
    src: "/images/restaurants/R004.jpg",
    alt: "Royal Corner 4 — aromatic saffron biryani garnished with fresh mint in a hammered copper handi beside raita",
  },
  R005: {
    src: "/images/restaurants/R005.jpg",
    alt: "Tadka Junction 5 — loaded dahi puri chaat topped with sev and pomegranate alongside crisp puris and green mint pani",
  },
  R006: {
    src: "/images/restaurants/R006.jpg",
    alt: "Sweet House 6 — fresh healthy grain and chickpea salad with cherry tomatoes and herbs in a dark bowl",
  },
  R007: {
    src: "/images/restaurants/R007.jpg",
    alt: "Dosa Junction 7 — traditional Indian desserts featuring warm gulab jamun and saffron rasmalai with pistachios",
  },
  R008: {
    src: "/images/restaurants/R008.jpg",
    alt: "Dosa Cafe 8 — Mumbai-style vada pav with spiced green and red chutneys beside green chillies",
  },
  R009: {
    src: "/images/restaurants/R009.jpg",
    alt: "Dragon Express 9 — rich North Indian paneer curry swirled with cream in a copper handi with naan and steamed rice",
  },
  R010: {
    src: "/images/restaurants/R010.jpg",
    alt: "Tiffin Hub 10 — South Indian vegetarian thali on a banana leaf with steamed rice, sambar, poriyal, and crisp papad",
  },
  R011: {
    src: "/images/restaurants/R011.jpg",
    alt: "Desi Darbar 11 — Indo-Chinese chilli paneer with bell peppers and spring onions alongside fried rice",
  },
  R012: {
    src: "/images/restaurants/R012.jpg",
    alt: "Desi House 12 — fragrant saffron chicken biryani garnished with fresh mint in a copper handi beside raita",
  },
  R013: {
    src: "/images/restaurants/R013.jpg",
    alt: "Spice Junction 13 — colorful Indian street-food chaat with sev and pomegranate beside crisp puris and green mint pani",
  },
  R014: {
    src: "/images/restaurants/R014.jpg",
    alt: "Urban Kitchen 14 — wholesome chickpea and grain salad with cherry tomatoes and fresh parsley in a dark bowl",
  },
  R015: {
    src: "/images/restaurants/R015.jpg",
    alt: "Spice Kitchen 15 — spiced coastal fish curry garnished with coriander in a copper bowl beside steamed rice",
  },
  R016: {
    src: "/images/restaurants/R016.jpg",
    alt: "Spice Kitchen 16 — smoky char-grilled tandoori prawns served with fresh lemon wedges and green chutney",
  },
  R017: {
    src: "/images/restaurants/R017.jpg",
    alt: "Masala Kitchen 17 — creamy North Indian paneer butter masala in a copper handi with toasted naan",
  },
  R018: {
    src: "/images/restaurants/R018.jpg",
    alt: "Masala Junction 18 — golden crispy South Indian dosa served with coconut chutney and sambar on a banana leaf",
  },
  R019: {
    src: "/images/restaurants/R019.jpg",
    alt: "Royal Co 19 — stir-fried veg hakka noodles tossed with carrots and green bell peppers in a dark bowl",
  },
  R020: {
    src: "/images/restaurants/R020.jpg",
    alt: "Green House 20 — aromatic vegetable biryani with peas, carrots, saffron basmati rice, and mint garnish",
  },
  R021: {
    src: "/images/restaurants/R021.jpg",
    alt: "Dosa Cafe 21 — crispy golden aloo tikki chaat topped with curd, chutneys, sev, and pomegranate seeds",
  },
  R022: {
    src: "/images/restaurants/R022.jpg",
    alt: "Tiffin Express 22 — Andhra-style spicy masala fish fry fillets garnished with curry leaves and lemon wedges",
  },
  R023: {
    src: "/images/restaurants/R023.jpg",
    alt: "Chaat Point 23 — warm saffron jalebi spirals glazed in sugar syrup and garnished with crushed pistachios",
  },
  R024: {
    src: "/images/restaurants/R024.jpg",
    alt: "Urban Darbar 24 — Chettinad crab masala simmered in a rich roasted pepper spice gravy in a copper bowl",
  },
  R025: {
    src: "/images/restaurants/R025.jpg",
    alt: "Dosa Co 25 — creamy dal makhani swirled with butter and cream in a hammered copper handi beside garlic naan",
  },
  R026: {
    src: "/images/restaurants/R026.jpg",
    alt: "Urban Co 26 — crisp golden lacy rava onion dosa served on a banana leaf with sambar and coconut chutney",
  },
  R027: {
    src: "/images/restaurants/R027.jpg",
    alt: "Sweet House 27 — glossy Indo-Chinese veg manchurian balls in garlic-chilli sauce topped with spring onions",
  },
  R028: {
    src: "/images/restaurants/R028.jpg",
    alt: "Urban Express 28 — Hyderabadi mutton dum biryani with saffron basmati rice and caramelized onions in a clay handi",
  },
  R029: {
    src: "/images/restaurants/R029.jpg",
    alt: "Tadka Junction 29 — fluffy steamed podi idlis coated in spiced gunpowder and ghee with curry leaves",
  },
  R030: {
    src: "/images/restaurants/R030.jpg",
    alt: "Green Express 30 — fresh sprouts and avocado grain bowl with cucumber, cherry tomatoes, and lime",
  },
  R031: {
    src: "/images/restaurants/R031.jpg",
    alt: "Biryani Express 31 — golden creamy Mysore pak fudge squares garnished with pistachios on a brass plate",
  },
  R032: {
    src: "/images/restaurants/R032.jpg",
    alt: "Dosa Point 32 — Malvani kingfish curry in spiced coconut-red gravy in a copper bowl beside steamed rice",
  },
  R033: {
    src: "/images/restaurants/R033.jpg",
    alt: "Tadka Express 33 — smoky kadai paneer with bell peppers and onions in a copper kadai with butter roti",
  },
  R034: {
    src: "/images/restaurants/R034.jpg",
    alt: "Chaat Darbar 34 — soft South Indian onion tomato uttapam garnished with coriander alongside chutney and sambar",
  },
  R035: {
    src: "/images/restaurants/R035.jpg",
    alt: "Dosa Point 35 — crispy honey chilli potato fingers tossed with sesame seeds and spring onions in a dark bowl",
  },
  R036: {
    src: "/images/restaurants/R036.jpg",
    alt: "Sweet Kitchen 36 — Ambur mutton biryani with spiced seeraga samba rice, boiled egg half, and brinjal curry",
  },
  R037: {
    src: "/images/restaurants/R037.jpg",
    alt: "Urban Co 37 — crispy street-food masala bhel puri chaat topped with puffed rice, sev, onions, and coriander",
  },
  R038: {
    src: "/images/restaurants/R038.jpg",
    alt: "Dosa Point 38 — fresh quinoa, beetroot, cucumber, and pomegranate power salad garnished with mint",
  },
  R039: {
    src: "/images/restaurants/R039.jpg",
    alt: "Sweet Kitchen 39 — saffron-cardamom kulfi falooda topped with rose syrup, basil seeds, and slivered almonds",
  },
  R040: {
    src: "/images/restaurants/R040.jpg",
    alt: "Sweet Express 40 — spicy garlic butter prawn masala stir-fry with curry leaves and lime on a slate plate",
  },
  R041: {
    src: "/images/restaurants/R041.jpg",
    alt: "Dosa House 41 — smoky tandoori paneer tikka skewers with charred peppers, red onions, and mint chutney",
  },
  R042: {
    src: "/images/restaurants/R042.jpg",
    alt: "Biryani Co 42 — golden crispy medu vada fritters on a banana leaf with drumstick sambar and coconut chutney",
  },
  R043: {
    src: "/images/restaurants/R043.jpg",
    alt: "Grill Co 43 — creamy emerald palak paneer spinach curry in a copper bowl served with butter roti",
  },
  R044: {
    src: "/images/restaurants/R044.jpg",
    alt: "Chaat Corner 44 — Kolkata chicken biryani with saffron rice, spiced potato, boiled egg half, and raita",
  },
  R045: {
    src: "/images/restaurants/R045.jpg",
    alt: "Chaat Corner 45 — spicy Mumbai pav bhaji with buttered vegetable mash, toasted pav, chopped onion, and lemon",
  },
  R046: {
    src: "/images/restaurants/R046.jpg",
    alt: "Royal Kitchen 46 — healthy Greek chickpea and paneer salad with olives, cucumber, cherry tomatoes, and herbs",
  },
  R047: {
    src: "/images/restaurants/R047.jpg",
    alt: "Coastal Point 47 — chilled creamy mango shrikhand topped with mango cubes, saffron, and pistachio slivers",
  },
  R048: {
    src: "/images/restaurants/R048.jpg",
    alt: "Chaat House 48 — crispy South Indian calamari squid fry tossed with curry leaves, dried red chillies, and onion",
  },
  R049: {
    src: "/images/restaurants/R049.jpg",
    alt: "Chaat House 49 — North Indian chole bhature with spiced chickpea curry, fluffy golden bhature, red onion, and lemon",
  },
  R050: {
    src: "/images/restaurants/R050.jpg",
    alt: "Spice Point 50 — golden crispy samosas plated beside emerald mint chutney and sweet tamarind chutney",
  },
  R051: {
    src: "/images/restaurants/R051.jpg",
    alt: "Dosa Junction 51 — glossy Kung Pao chicken stir-fry with roasted peanuts, bell peppers, and dried red chillies",
  },
  R052: {
    src: "/images/restaurants/R052.jpg",
    alt: "Urban Junction 52 — fragrant paneer tikka dum biryani layered with saffron rice and fried onions in a clay handi",
  },
  R053: {
    src: "/images/restaurants/R053.jpg",
    alt: "Dosa Cafe 53 — spiced Kutchi dabeli stuffed pav topped with pomegranate, roasted peanuts, and crisp sev",
  },
  R054: {
    src: "/images/restaurants/R054.jpg",
    alt: "Tiffin Corner 54 — wholesome golden millet khichdi with moong dal, carrots, peas, and fresh coriander",
  },
  R055: {
    src: "/images/restaurants/R055.jpg",
    alt: "Desi Cafe 55 — soft saffron rasmalai patties in creamy rabri milk garnished with pistachios and rose petals",
  },
  R056: {
    src: "/images/restaurants/R056.jpg",
    alt: "Tadka Cafe 56 — whole grilled tandoori pomfret fish dusted with coastal spices beside onion, chutney, and lemon",
  },
  R057: {
    src: "/images/restaurants/R057.jpg",
    alt: "Tadka Co 57 — roasted pumpkin, baby spinach, and chickpea healthy salad bowl topped with feta and seeds",
  },
  R058: {
    src: "/images/restaurants/R058.jpg",
    alt: "Dosa Darbar 58 — fragrant golden South Indian lemon rice tempered with peanuts, curry leaves, and red chillies",
  },
  R059: {
    src: "/images/restaurants/R059.jpg",
    alt: "Grill Cafe 59 — steaming vegetarian dim sum momos in a bamboo steamer beside spicy red chilli garlic sauce",
  },
  R060: {
    src: "/images/restaurants/R060.jpg",
    alt: "Masala House 60 — aromatic egg biryani with spiced masala eggs nestled in golden saffron basmati rice",
  },
  R061: {
    src: "/images/restaurants/R061.jpg",
    alt: "Royal Darbar 61 — crispy golden sev puri flat puris topped with spiced potato, chutneys, onions, and fine sev",
  },
  R062: {
    src: "/images/restaurants/R062.jpg",
    alt: "Dragon Point 62 — fresh Mediterranean lentil tabbouleh and grilled zucchini salad with cherry tomatoes and lemon",
  },
  R063: {
    src: "/images/restaurants/R063.jpg",
    alt: "Tiffin Darbar 63 — saffron malai ghevar honeycomb disc dessert topped with rabri cream, rose petals, and pistachios",
  },
  R064: {
    src: "/images/restaurants/R064.jpg",
    alt: "Spice House 64 — crispy golden ghee roast masala dosa rolled on a banana leaf with chutneys and sambar",
  },
  R065: {
    src: "/images/restaurants/R065.jpg",
    alt: "Desi Darbar 65 — rich creamy butter chicken swirled with butter and cream in a copper handi beside naan",
  },
  R066: {
    src: "/images/restaurants/R066.jpg",
    alt: "Dragon Hub 66 — savory South Indian ven pongal topped with roasted cashews, black pepper, and curry leaves",
  },
  R067: {
    src: "/images/restaurants/R067.jpg",
    alt: "Dragon Hub 67 — fiery Indo-Chinese Schezwan fried rice tossed with bell peppers, carrots, and spring onions",
  },
  R068: {
    src: "/images/restaurants/R068.jpg",
    alt: "Masala Cafe 68 — aromatic veg dum biryani with saffron basmati rice, cashews, and fried onions in a clay pot",
  },
  R069: {
    src: "/images/restaurants/R069.jpg",
    alt: "Dragon Kitchen 69 — golden puffed kachori served with tangy spiced potato sabzi and fresh mint chutney",
  },
  R070: {
    src: "/images/restaurants/R070.jpg",
    alt: "Biryani Hub 70 — wholesome green spinach moong dal khichdi topped with steamed broccoli and toasted seeds",
  },
  R071: {
    src: "/images/restaurants/R071.jpg",
    alt: "Tiffin Cafe 71 — lacy South Indian fermented rice appam served with creamy vegetable coconut stew",
  },
  R072: {
    src: "/images/restaurants/R072.jpg",
    alt: "Biryani Cafe 72 — spicy Chettinad prawn thokku masala roast garnished with curry leaves and red onion rings",
  },
  R073: {
    src: "/images/restaurants/R073.jpg",
    alt: "Tadka Cafe 73 — classic North Indian chole bhature with spiced chickpeas, puffed bhature, red onion rings, and lemon",
  },
  R074: {
    src: "/images/restaurants/R074.jpg",
    alt: "Desi Kitchen 74 — golden folded masala dosa filled with potato masala beside sambar and two chutneys",
  },
  R075: {
    src: "/images/restaurants/R075.jpg",
    alt: "Coastal Corner 75 — glossy crispy chilli paneer stir-fry tossed with red and green bell peppers and scallions",
  },
  R076: {
    src: "/images/restaurants/R076.jpg",
    alt: "Tiffin Express 76 — fragrant zafrani chicken dum biryani in a copper handi topped with fried onions and mint",
  },
  R077: {
    src: "/images/restaurants/R077.jpg",
    alt: "Green Cafe 77 — spicy Maharashtrian misal pav topped with crunchy farsan, red onions, and lemon beside pav",
  },
  R078: {
    src: "/images/restaurants/R078.jpg",
    alt: "Tadka Junction 78 — slow-braised Kashmiri rogan josh curry with ginger juliennes in a copper bowl beside rice",
  },
  R079: {
    src: "/images/restaurants/R079.jpg",
    alt: "Spice Kitchen 79 — warm gajar ka halwa carrot pudding garnished with saffron, roasted cashews, and pistachios",
  },
  R080: {
    src: "/images/restaurants/R080.jpg",
    alt: "Sweet Point 80 — golden crispy masala fish fingers served with red onion rings, mint chutney, and lime",
  },
  R081: {
    src: "/images/restaurants/R081.jpg",
    alt: "Sweet Kitchen 81 — hearty Amritsari chole masala served with puffed golden kulcha, onions, and green chilli",
  },
  R082: {
    src: "/images/restaurants/R082.jpg",
    alt: "Green Hub 82 — South Indian steamed idli and crispy golden vada with sambar and coconut chutney on a banana leaf",
  },
  R083: {
    src: "/images/restaurants/R083.jpg",
    alt: "Dragon Point 83 — Indo-Chinese vegetable fried rice tossed with green peas, carrots, and spring onions",
  },
  R084: {
    src: "/images/restaurants/R084.jpg",
    alt: "Tadka Point 84 — fragrant spiced chicken biryani layered with saffron rice and fresh mint in a copper handi",
  },
  R085: {
    src: "/images/restaurants/R085.jpg",
    alt: "Sweet Corner 85 — fluffy rava idli studded with cashews and curry leaves beside vegetable saagu and coconut chutney",
  },
  R086: {
    src: "/images/restaurants/R086.jpg",
    alt: "Tadka Co 86 — fresh healthy paneer and mixed greens salad with cherry tomatoes, red onion, and herbs",
  },
  R087: {
    src: "/images/restaurants/R087.jpg",
    alt: "Dosa Co 87 — strawberry ice cream dessert drizzled with chocolate sauce in a glass coupe with strawberries",
  },
  R088: {
    src: "/images/restaurants/R088.jpg",
    alt: "Masala Express 88 — spicy Mangalorean fish ghee roast glazed in crimson roasted masala with curry leaves and lime",
  },
  R089: {
    src: "/images/restaurants/R089.jpg",
    alt: "Spice Express 89 — rich North Indian paneer curry swirled with cream in a copper handi with naan and steamed rice",
  },
  R090: {
    src: "/images/restaurants/R090.jpg",
    alt: "Tiffin Junction 90 — South Indian banana-leaf vegetarian thali with steamed rice, sambar, poriyal, and crisp papad",
  },
  R091: {
    src: "/images/restaurants/R091.jpg",
    alt: "Sweet Junction 91 — crispy golden vegetable spring rolls served with sweet chilli dipping sauce on slate",
  },
  R092: {
    src: "/images/restaurants/R092.jpg",
    alt: "Chaat Darbar 92 — wok-tossed veg chow mein noodles with shredded cabbage, bell peppers, and spring onions",
  },
  R093: {
    src: "/images/restaurants/R093.jpg",
    alt: "Biryani Express 93 — crisp raj kachori stuffed with potatoes, sprouts, curd, chutneys, sev, and pomegranate",
  },
  R094: {
    src: "/images/restaurants/R094.jpg",
    alt: "Spice House 94 — healthy tofu, steamed broccoli, edamame, carrots, and sesame quinoa bowl",
  },
  R095: {
    src: "/images/restaurants/R095.jpg",
    alt: "Urban Express 95 — warm saffron badam kheer rice pudding topped with slivered almonds, pistachios, and rose petals",
  },
  R096: {
    src: "/images/restaurants/R096.jpg",
    alt: "Biryani Hub 96 — golden Kerala coconut fish moilee curry simmered with curry leaves in a clay pot",
  },
  R097: {
    src: "/images/restaurants/R097.jpg",
    alt: "Dosa Junction 97 — rich paneer lababdar topped with grated paneer in a copper handi beside flaky lachha paratha",
  },
  R098: {
    src: "/images/restaurants/R098.jpg",
    alt: "Dosa Junction 98 — stack of soft golden set dosas on a banana leaf with coconut chutney and vegetable saagu",
  },
  R099: {
    src: "/images/restaurants/R099.jpg",
    alt: "Coastal Co 99 — fiery Goan prawn balchao stir-fry with curry leaves and lime wedge in a dark bowl",
  },
  R100: {
    src: "/images/restaurants/R100.jpg",
    alt: "Masala Point 100 — Nizami kachchi gosht mutton biryani with saffron rice and mint beside mirchi ka salan",
  },
  R101: {
    src: "/images/restaurants/R101.jpg",
    alt: "Dosa Darbar 101 — crispy golden pani puri with spiced potato-chickpea filling and chilled green mint pani",
  },
  R102: {
    src: "/images/restaurants/R102.jpg",
    alt: "Coastal Express 102 — grilled paneer tikka salad with cucumber ribbons, cherry tomatoes, pomegranate, and mint dressing",
  },
  R103: {
    src: "/images/restaurants/R103.jpg",
    alt: "Green Cafe 103 — golden shahi tukda double ka meetha topped with saffron rabri, pistachios, and rose petals",
  },
  R104: {
    src: "/images/restaurants/R104.jpg",
    alt: "Chaat Express 104 — sizzling tawa surmai kingfish fry with curry leaves, onion rings, and lime wedges on slate",
  },
  R105: {
    src: "/images/restaurants/R105.jpg",
    alt: "Spice Junction 105 — hearty North Indian rajma chawal red kidney bean curry in a copper bowl beside basmati rice",
  },
  R106: {
    src: "/images/restaurants/R106.jpg",
    alt: "Tadka House 106 — fresh moong sprouts chaat bowl with pomegranate seeds, cucumber, tomato, and lemon",
  },
  R107: {
    src: "/images/restaurants/R107.jpg",
    alt: "Masala Express 107 — steaming vegetarian hot and sour soup with mushrooms, tofu, carrots, and spring onions",
  },
  R108: {
    src: "/images/restaurants/R108.jpg",
    alt: "Grill Darbar 108 — aromatic Dindigul chicken biryani made with spiced seeraga samba rice beside raita",
  },
  R109: {
    src: "/images/restaurants/R109.jpg",
    alt: "Urban Junction 109 — golden crispy masala bread pakora halves served with mint and tamarind chutneys",
  },
  R110: {
    src: "/images/restaurants/R110.jpg",
    alt: "Urban Darbar 110 — healthy grilled chicken quinoa power bowl with avocado, cherry tomatoes, and greens",
  },
  R111: {
    src: "/images/restaurants/R111.jpg",
    alt: "Sweet Co 111 — saffron pistachio kulfi popsicles garnished with crushed pistachios and dried rose petals",
  },
  R112: {
    src: "/images/restaurants/R112.jpg",
    alt: "Coastal Corner 112 — spicy Andhra prawn pulao tossed with caramelized onions, green chillies, and lime wedges",
  },
  R113: {
    src: "/images/restaurants/R113.jpg",
    alt: "Coastal Kitchen 113 — Punjabi sarson da saag topped with white butter in a clay pot beside makki di roti and jaggery",
  },
  R114: {
    src: "/images/restaurants/R114.jpg",
    alt: "Coastal Point 114 — golden crispy kal dosa served on a banana leaf with red kara chutney, coconut chutney, and sambar",
  },
  R115: {
    src: "/images/restaurants/R115.jpg",
    alt: "Urban Point 115 — glossy gobi manchurian cauliflower florets tossed in garlic-chilli sauce with spring onions",
  },
  R116: {
    src: "/images/restaurants/R116.jpg",
    alt: "Tiffin Co 116 — fragrant Sindhi chicken biryani with spiced potatoes, saffron rice, plums, and mint beside raita",
  },
  R117: {
    src: "/images/restaurants/R117.jpg",
    alt: "Dragon Corner 117 — golden ragda pattice potato patties topped with white pea curry, chutneys, sev, and onions",
  },
  R118: {
    src: "/images/restaurants/R118.jpg",
    alt: "Biryani Corner 118 — roasted chickpea and millet bowl with cucumber, cherry tomatoes, creamy hummus, and mint",
  },
  R119: {
    src: "/images/restaurants/R119.jpg",
    alt: "Urban Kitchen 119 — warm golden besan ladoo sweet spheres garnished with slivered almonds on a brass plate",
  },
  R120: {
    src: "/images/restaurants/R120.jpg",
    alt: "Urban Point 120 — wok-tossed crispy chilli mushroom stir-fry with bell peppers, dried chillies, and scallions",
  },
};

export function getRestaurantImage(restaurant: {
  id: string;
  cuisine: string | null | undefined;
}): string | null {
  void restaurant.cuisine;
  return RESTAURANT_IMAGE_MAP[restaurant.id]?.src ?? null;
}

export function getRestaurantImageAlt(restaurant: {
  id: string;
  name: string;
  cuisine: string | null | undefined;
}): string {
  const mapped = RESTAURANT_IMAGE_MAP[restaurant.id]?.alt;
  if (mapped) return mapped;
  return `${restaurant.name} — ${restaurant.cuisine ?? "Restaurant"} cuisine`;
}
