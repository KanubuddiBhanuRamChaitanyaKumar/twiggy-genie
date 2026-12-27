import { describe, expect, it } from "vitest";
import {
  getNextSelectedAddressId,
  resolveSelectedAddress,
} from "@/lib/address-selection";
import type { Address } from "@/types/checkout";

const ADDR_BLR: Address = {
  id: "00000000-0000-4000-8000-00000000b001",
  label: "Bengaluru Home",
  address_line: "42 MG Road",
  city: "Bengaluru",
  state: "Karnataka",
  postal_code: "560001",
  latitude: 12.9716,
  longitude: 77.5946,
  is_default: true,
};

const ADDR_DELHI: Address = {
  id: "00000000-0000-4000-8000-00000000d001",
  label: "Delhi Office",
  address_line: "10 Connaught Road",
  city: "Delhi",
  state: "Delhi",
  postal_code: "110001",
  latitude: 28.6139,
  longitude: 77.209,
  is_default: false,
};

describe("saved delivery address selection across cities", () => {
  it("switches cleanly between two saved addresses in different cities and distinguishes selected vs default", () => {
    const addresses = [ADDR_BLR, ADDR_DELHI];

    // Default picked only when no explicit selection exists
    expect(resolveSelectedAddress(addresses, "")?.id).toBe(ADDR_BLR.id);
    expect(
      getNextSelectedAddressId({ addresses, currentSelectedAddressId: "", storedSelectedAddressId: "" })
    ).toBe(ADDR_BLR.id);

    // Explicitly selecting non-default Delhi address resolves Delhi (NOT default Bengaluru)
    const selectedDelhi = resolveSelectedAddress(addresses, ADDR_DELHI.id);
    expect(selectedDelhi?.id).toBe(ADDR_DELHI.id);
    expect(selectedDelhi?.city).toBe("Delhi");
    expect(selectedDelhi?.is_default).toBe(false);
  });

  it("preserves explicit non-default selection across account reloads, profile saves, and page refreshes", () => {
    const addresses = [ADDR_BLR, ADDR_DELHI];

    // In-memory reload (e.g., saveProfile / delete unrelated address)
    expect(
      getNextSelectedAddressId({
        addresses,
        currentSelectedAddressId: ADDR_DELHI.id,
        storedSelectedAddressId: "",
      })
    ).toBe(ADDR_DELHI.id);

    // Page refresh (in-memory empty, persisted storage has Delhi)
    expect(
      getNextSelectedAddressId({
        addresses,
        currentSelectedAddressId: "",
        storedSelectedAddressId: ADDR_DELHI.id,
      })
    ).toBe(ADDR_DELHI.id);

    // Adding a new address passes preferredAddressId -> selects the newly added address without dropping Delhi from list
    expect(
      getNextSelectedAddressId({
        addresses,
        preferredAddressId: ADDR_DELHI.id,
        currentSelectedAddressId: ADDR_BLR.id,
      })
    ).toBe(ADDR_DELHI.id);
  });

  it("never silently falls back to default/first address when an explicit selected address is stale or invalid", () => {
    const addresses = [ADDR_BLR, ADDR_DELHI];
    const staleId = "00000000-0000-4000-8000-00000000dead";

    expect(resolveSelectedAddress(addresses, staleId)).toBeNull();
    expect(
      getNextSelectedAddressId({
        addresses,
        currentSelectedAddressId: staleId,
      })
    ).toBe("");
    expect(
      getNextSelectedAddressId({
        addresses,
        storedSelectedAddressId: staleId,
      })
    ).toBe("");
  });

  it("returns empty/null when no saved addresses exist", () => {
    expect(resolveSelectedAddress([], "")).toBeNull();
    expect(getNextSelectedAddressId({ addresses: [] })).toBe("");
  });
});
