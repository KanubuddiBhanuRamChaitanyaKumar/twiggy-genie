import { describe, expect, it } from "vitest";

import { DISH_IMAGE_MAP, getDishImage } from "@/lib/dish-images";

describe("dish image accuracy guards", () => {
  it("keeps verified dedicated images for exact dish variants", () => {
    expect(getDishImage("Butter Chicken (Regular) ")).toMatchObject({
      src: "/images/dishes/butter-chicken.jpg",
    });
    expect(getDishImage("Gulab Jamun (Combo)")).toMatchObject({
      src: "/images/dishes/gulab-jamun.jpg",
    });
    expect(getDishImage("Kadai Paneer (Large)")).toMatchObject({
      src: "/images/dishes/kadai-paneer.jpg",
    });
    expect(getDishImage("Masala Dosa")).toMatchObject({
      src: "/images/dishes/masala-dosa.jpg",
    });
    expect(getDishImage("Hyderabadi Chicken Biryani")).toMatchObject({
      src: "/images/dishes/hyderabadi-chicken-biryani.jpg",
    });
    expect(getDishImage("Idli Sambar")).toMatchObject({
      src: "/images/dishes/idli-sambar.jpg",
    });
    expect(getDishImage("Medu Vada")).toMatchObject({
      src: "/images/dishes/medu-vada.jpg",
    });
    expect(getDishImage("Mysore Masala Dosa")).toMatchObject({
      src: "/images/dishes/mysore-masala-dosa.jpg",
    });
    expect(getDishImage("Paneer Butter Masala")).toMatchObject({
      src: "/images/dishes/paneer-butter-masala.jpg",
    });
    expect(getDishImage("Paneer Tikka Salad (Large)")).toMatchObject({
      src: "/images/dishes/paneer-tikka-salad.jpg",
    });
    expect(getDishImage("Pani Puri (Regular)")).toMatchObject({
      src: "/images/dishes/pani-puri.jpg",
    });
    expect(getDishImage("Prawn Curry")).toMatchObject({
      src: "/images/dishes/prawn-curry.jpg",
    });
    expect(getDishImage("Quinoa Salad")).toMatchObject({
      src: "/images/dishes/quinoa-salad.jpg",
    });
    expect(getDishImage("Veg Hakka Noodles (Combo)")).toMatchObject({
      src: "/images/dishes/veg-hakka-noodles.jpg",
    });
    expect(getDishImage("Veg Manchurian")).toMatchObject({
      src: "/images/dishes/veg-manchurian.jpg",
    });
    expect(getDishImage("Veg Thali")).toMatchObject({
      src: "/images/dishes/veg-thali.jpg",
    });
  });

  it("does not present generic cuisine or restaurant banners as an exact dish photo", () => {
    expect(getDishImage("Unknown dish")).toBeNull();
  });

  it("only maps dedicated dish-image assets", () => {
    expect(
      Object.values(DISH_IMAGE_MAP).every((image) =>
        image.src.startsWith("/images/dishes/")
      )
    ).toBe(true);
  });
});
