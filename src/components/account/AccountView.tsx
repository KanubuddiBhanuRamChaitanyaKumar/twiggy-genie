"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  MapPin,
  Plus,
  ReceiptText,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  cn,
} from "@/components/ui";
import { formatCurrency } from "@/lib/format";
import type { Address } from "@/types/checkout";

const DIET_LABELS: Record<string, string> = {
  any: "No restriction",
  veg: "Vegetarian",
  eggetarian: "Eggetarian",
  nonveg: "Non-vegetarian",
  jain: "Jain",
};

export interface AccountViewProps {
  userEmail: string;
  fullName?: string;
  profileDiet: string;
  profileAllergens: string[];
  budget: string;
  profileCity: string;
  cities: string[];
  allergens: string[];
  addresses: Address[];
  selectedAddressId: string;
  showAddressForm: boolean;
  addressLabel: string;
  addressLine: string;
  addressCity: string;
  addressState: string;
  postalCode: string;
  latitude: string;
  longitude: string;
  ordersCount: number;
  busy: boolean;
  initialSection?: "personal" | "preferences" | "addresses";
  onProfileDietChange: (value: string) => void;
  onToggleAllergen: (allergen: string) => void;
  onBudgetChange: (value: string) => void;
  onProfileCityChange: (value: string) => void;
  onSaveProfile: (event: React.FormEvent<HTMLFormElement>) => void;
  onSelectAddress: (addressId: string) => void;
  onDeleteAddress: (addressId: string) => void;
  onToggleAddressForm: (open: boolean) => void;
  onAddressLabelChange: (value: string) => void;
  onAddressLineChange: (value: string) => void;
  onAddressCityChange: (city: string) => void;
  onAddressStateChange: (value: string) => void;
  onPostalCodeChange: (value: string) => void;
  onLatitudeChange: (value: string) => void;
  onLongitudeChange: (value: string) => void;
  onCreateAddress: (event: React.FormEvent<HTMLFormElement>) => void;
  onOpenOrders: () => void;
  onLogout: () => void;
}

type SectionKey = "personal" | "preferences" | "addresses";

function getInitials(fullName: string | undefined, email: string): string {
  const source = (fullName || "").trim() || email.split("@")[0] || "U";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AccountView({
  userEmail,
  fullName,
  profileDiet,
  profileAllergens,
  budget,
  profileCity,
  cities,
  allergens,
  addresses,
  selectedAddressId,
  showAddressForm,
  addressLabel,
  addressLine,
  addressCity,
  addressState,
  postalCode,
  latitude,
  longitude,
  ordersCount,
  busy,
  initialSection = "preferences",
  onProfileDietChange,
  onToggleAllergen,
  onBudgetChange,
  onProfileCityChange,
  onSaveProfile,
  onSelectAddress,
  onDeleteAddress,
  onToggleAddressForm,
  onAddressLabelChange,
  onAddressLineChange,
  onAddressCityChange,
  onAddressStateChange,
  onPostalCodeChange,
  onLatitudeChange,
  onLongitudeChange,
  onCreateAddress,
  onOpenOrders,
  onLogout,
}: AccountViewProps) {
  const [openSection, setOpenSection] = useState<SectionKey>(initialSection);

  const displayName = fullName?.trim() || "";
  const initials = getInitials(displayName, userEmail);
  const dietLabel = DIET_LABELS[profileDiet] ?? "No restriction";
  const allergenSummary =
    profileAllergens.length > 0
      ? `${profileAllergens.length} allergen${profileAllergens.length === 1 ? "" : "s"} avoided`
      : "No allergens set";

  function toggleSection(section: SectionKey) {
    setOpenSection(section);
  }

  return (
    <section aria-labelledby="profile-page-heading" className="space-y-4 pb-6 md:space-y-6">
      {/* Twiggy Genie Account Header (only real authenticated profile fields) */}
      <header className="relative overflow-hidden rounded-[20px] bg-forest p-4 text-canvas shadow-card md:rounded-[24px] md:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_90%_0%,rgba(201,239,120,0.22)_0%,rgba(201,239,120,0)_58%)]"
        />
        <div className="relative flex items-center gap-3.5 md:gap-4">
          <div
            aria-hidden="true"
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-lime font-heading text-base font-extrabold text-forest md:size-14 md:text-lg"
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-lime md:text-[11px]">
              Your account
            </p>
            <h1
              id="profile-page-heading"
              className="truncate font-heading text-xl font-bold tracking-tight text-canvas md:text-2xl"
            >
              {displayName || userEmail}
            </h1>
            {displayName ? (
              <p className="truncate text-xs text-mist md:text-sm">{userEmail}</p>
            ) : (
              <p className="text-xs text-mist md:text-sm">
                {profileCity} · {dietLabel}
              </p>
            )}
          </div>
        </div>

        {/* Compact mobile quick-jump tiles */}
        <div className="relative mt-4 grid grid-cols-3 gap-2 md:hidden">
          <button
            type="button"
            onClick={() => setOpenSection("preferences")}
            className={cn(
              "flex flex-col items-center gap-1 rounded-[12px] border px-2 py-2.5 text-[11px] font-semibold transition-colors",
              openSection === "preferences"
                ? "border-lime bg-lime text-forest"
                : "border-lime/25 bg-lime/10 text-canvas"
            )}
          >
            <ShieldCheck className="size-4" aria-hidden="true" />
            <span>Preferences</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenSection("addresses")}
            className={cn(
              "flex flex-col items-center gap-1 rounded-[12px] border px-2 py-2.5 text-[11px] font-semibold transition-colors",
              openSection === "addresses"
                ? "border-lime bg-lime text-forest"
                : "border-lime/25 bg-lime/10 text-canvas"
            )}
          >
            <MapPin className="size-4" aria-hidden="true" />
            <span>Addresses</span>
          </button>
          <button
            type="button"
            onClick={onOpenOrders}
            className="flex flex-col items-center gap-1 rounded-[12px] border border-lime/25 bg-lime/10 px-2 py-2.5 text-[11px] font-semibold text-canvas transition-colors hover:bg-lime/15"
          >
            <ReceiptText className="size-4" aria-hidden="true" />
            <span>Orders{ordersCount > 0 ? ` (${ordersCount})` : ""}</span>
          </button>
        </div>
      </header>

      {/* Mobile compact summary navigation list */}
      <nav
        aria-label="Account sections"
        className="divide-y divide-border-subtle overflow-hidden rounded-[18px] border border-border-subtle bg-surface shadow-card lg:hidden"
      >
        <button
          type="button"
          onClick={() => toggleSection("personal")}
          aria-expanded={openSection === "personal"}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-subtle"
        >
          <UserIcon className="size-4 shrink-0 text-forest" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-charcoal">
              Personal account info
            </p>
            <p className="truncate text-xs text-secondary">{userEmail}</p>
          </div>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-secondary transition-transform",
              openSection === "personal" && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>

        {openSection === "personal" ? (
          <div className="space-y-2.5 bg-canvas/70 px-4 py-3.5 text-sm">
            {displayName ? (
              <div className="flex items-center justify-between gap-3">
                <span className="text-secondary">Name</span>
                <span className="font-semibold text-charcoal">{displayName}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3">
              <span className="text-secondary">Email</span>
              <span className="truncate font-semibold text-charcoal">
                {userEmail}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-secondary">Preferred city</span>
              <span className="font-semibold text-charcoal">{profileCity}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-secondary">Default budget</span>
              <span className="font-semibold tabular-nums text-charcoal">
                {budget.trim() ? formatCurrency(Number(budget)) : "Not set"}
              </span>
            </div>
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => toggleSection("preferences")}
          aria-expanded={openSection === "preferences"}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-subtle"
        >
          <ShieldCheck className="size-4 shrink-0 text-forest" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-charcoal">
              Food preferences &amp; allergens
            </p>
            <p className="truncate text-xs text-secondary">
              {dietLabel} · {allergenSummary}
            </p>
          </div>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-secondary transition-transform",
              openSection === "preferences" && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={() => toggleSection("addresses")}
          aria-expanded={openSection === "addresses"}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-subtle"
        >
          <MapPin className="size-4 shrink-0 text-forest" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-charcoal">
              Saved delivery addresses
            </p>
            <p className="truncate text-xs text-secondary">
              {addresses.length === 0
                ? "No addresses saved"
                : `${addresses.length} saved address${addresses.length === 1 ? "" : "es"}`}
            </p>
          </div>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-secondary transition-transform",
              openSection === "addresses" && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onOpenOrders}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-subtle"
        >
          <ReceiptText className="size-4 shrink-0 text-forest" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-charcoal">Order history</p>
            <p className="text-xs text-secondary">
              {ordersCount === 0
                ? "View and track your orders"
                : `${ordersCount} order${ordersCount === 1 ? "" : "s"}`}
            </p>
          </div>
          <ChevronRight
            className="size-4 shrink-0 text-secondary"
            aria-hidden="true"
          />
        </button>
      </nav>

      {/* Main content panels: on mobile only active section shows; on desktop both columns stay visible */}
      <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-6">
        <div
          className={cn(
            openSection === "preferences" ? "block" : "hidden lg:block"
          )}
        >
          <Card padding="lg" className="rounded-[20px] p-4 shadow-card md:rounded-[24px] md:p-6">
            <form onSubmit={onSaveProfile} className="space-y-4 md:space-y-5">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className="h-5 w-5 text-forest"
                    aria-hidden="true"
                  />
                  <h2 className="font-heading text-lg font-bold text-charcoal md:text-xl">
                    Food preferences
                  </h2>
                </div>
                <p className="mt-1 text-xs text-secondary md:text-sm">
                  Used by backend dietary and allergen safety checks.
                </p>
              </div>

              <Select
                label="Dietary preference"
                value={profileDiet}
                onChange={(e) => onProfileDietChange(e.target.value)}
                options={[
                  { value: "any", label: "No restriction" },
                  { value: "veg", label: "Vegetarian" },
                  { value: "eggetarian", label: "Eggetarian" },
                  { value: "nonveg", label: "Non-vegetarian" },
                  { value: "jain", label: "Jain" },
                ]}
              />

              <fieldset>
                <legend className="mb-2 text-sm font-semibold text-charcoal">
                  Allergens to avoid
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {allergens.map((allergen) => {
                    const checked = profileAllergens.includes(allergen);
                    return (
                      <label
                        key={allergen}
                        className={cn(
                          "flex min-h-10 cursor-pointer items-center gap-2 rounded-[12px] border px-3 py-2 text-sm font-medium transition-colors md:min-h-11",
                          checked
                            ? "border-forest bg-success-bg text-forest"
                            : "border-border-subtle bg-subtle text-charcoal hover:border-forest/30"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleAllergen(allergen)}
                          className="h-4 w-4 shrink-0 accent-forest"
                        />
                        <span className="capitalize">
                          {allergen.replace("_", " ")}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <Input
                label="Default food budget (₹)"
                type="number"
                min="0"
                value={budget}
                onChange={(e) => onBudgetChange(e.target.value)}
                placeholder="e.g. 500"
              />

              <Select
                label="Preferred city"
                value={profileCity}
                onChange={(e) => onProfileCityChange(e.target.value)}
                options={cities.map((item) => ({
                  value: item,
                  label: item,
                }))}
              />

              <Button
                type="submit"
                variant="primary"
                fullWidth
                isLoading={busy}
              >
                {busy ? "Saving..." : "Save preferences"}
              </Button>
            </form>
          </Card>
        </div>

        <div
          className={cn(
            openSection === "addresses" ? "block" : "hidden lg:block"
          )}
        >
          <Card padding="lg" className="rounded-[20px] p-4 shadow-card md:rounded-[24px] md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <MapPin
                    className="h-5 w-5 text-forest"
                    aria-hidden="true"
                  />
                  <h2 className="font-heading text-lg font-bold text-charcoal md:text-xl">
                    Delivery addresses
                  </h2>
                </div>
                <p className="mt-1 text-xs text-secondary md:text-sm">
                  Choose where your order should arrive.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onToggleAddressForm(!showAddressForm)}
                leadingIcon={
                  showAddressForm ? undefined : <Plus className="h-4 w-4" />
                }
              >
                {showAddressForm ? "Close" : "Add address"}
              </Button>
            </div>

            {addresses.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  icon={<MapPin className="h-5 w-5" />}
                  title="No saved addresses"
                  description="Add a delivery address before checkout."
                />
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {addresses.map((address) => {
                  const isSelected = selectedAddressId === address.id;
                  return (
                    <div
                      key={address.id}
                      className={cn(
                        "rounded-[14px] border p-3.5 transition-colors md:rounded-[16px] md:p-4",
                        isSelected
                          ? "border-forest bg-success-bg"
                          : "border-border-subtle bg-surface hover:border-forest/30"
                      )}
                    >
                      <label className="flex cursor-pointer gap-3">
                        <input
                          type="radio"
                          name="deliveryAddress"
                          checked={isSelected}
                          onChange={() => onSelectAddress(address.id)}
                          className="mt-1 h-4 w-4 shrink-0 accent-forest"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-heading text-sm font-bold text-charcoal">
                              {address.label || "Address"}
                            </span>
                            {isSelected ? (
                              <Badge tone="lime">Selected</Badge>
                            ) : null}
                            {address.is_default ? (
                              <Badge tone="neutral">Default</Badge>
                            ) : null}
                            {isSelected ? (
                              <Check
                                className="ml-auto h-4 w-4 shrink-0 text-forest"
                                aria-hidden="true"
                              />
                            ) : null}
                          </span>
                          <span className="mt-1 block break-words text-xs leading-5 text-secondary md:text-sm">
                            {address.address_line}, {address.city},{" "}
                            {address.state} - {address.postal_code}
                          </span>
                        </span>
                      </label>
                      <div className="mt-2.5 flex justify-end border-t border-border-subtle/70 pt-2">
                        <button
                          type="button"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-[8px] px-2 text-xs font-semibold text-danger-fg transition-colors hover:bg-danger-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger disabled:cursor-not-allowed disabled:opacity-60"
                          onClick={() => onDeleteAddress(address.id)}
                          disabled={busy}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Remove address
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {showAddressForm ? (
              <form
                onSubmit={onCreateAddress}
                className="mt-5 space-y-3.5 border-t border-border-subtle pt-4"
              >
                <h3 className="font-heading text-base font-bold text-charcoal">
                  Add a delivery address
                </h3>

                <Input
                  label="Label"
                  value={addressLabel}
                  onChange={(e) => onAddressLabelChange(e.target.value)}
                  placeholder="Label (Home / Work)"
                />

                <div>
                  <label
                    htmlFor="address-line-input"
                    className="mb-1.5 block text-sm font-semibold text-charcoal"
                  >
                    Street address
                  </label>
                  <textarea
                    id="address-line-input"
                    className="field min-h-20"
                    value={addressLine}
                    onChange={(e) => onAddressLineChange(e.target.value)}
                    placeholder="House number, street, area"
                    required
                    minLength={5}
                  />
                </div>

                <Select
                  label="City"
                  value={addressCity}
                  onChange={(e) => onAddressCityChange(e.target.value)}
                  options={cities.map((item) => ({
                    value: item,
                    label: item,
                  }))}
                />

                <Input
                  label="State"
                  value={addressState}
                  onChange={(e) => onAddressStateChange(e.target.value)}
                  placeholder="State"
                  required
                />

                <Input
                  label="PIN code"
                  value={postalCode}
                  onChange={(e) => onPostalCodeChange(e.target.value)}
                  placeholder="6-digit PIN code"
                  pattern="[0-9]{6}"
                  required
                />

                <p className="text-xs leading-relaxed text-secondary">
                  Delivery ETA uses these coordinates. Enter accurate latitude
                  and longitude for a better estimate.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Latitude"
                    type="number"
                    step="any"
                    value={latitude}
                    onChange={(e) => onLatitudeChange(e.target.value)}
                    placeholder="Latitude"
                    required
                  />
                  <Input
                    label="Longitude"
                    type="number"
                    step="any"
                    value={longitude}
                    onChange={(e) => onLongitudeChange(e.target.value)}
                    placeholder="Longitude"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  fullWidth
                  isLoading={busy}
                >
                  {busy ? "Saving..." : "Save address"}
                </Button>
              </form>
            ) : null}
          </Card>
        </div>
      </div>

      {/* Sign out */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-border-subtle bg-surface p-4 shadow-card">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-charcoal">Session</p>
          <p className="truncate text-xs text-secondary">
            Signed in as {userEmail}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={onLogout}
          leadingIcon={<LogOut className="h-4 w-4" />}
        >
          Sign out
        </Button>
      </div>
    </section>
  );
}
