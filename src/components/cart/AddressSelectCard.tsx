"use client";

import { useState } from "react";
import { AlertTriangle, Check, MapPin } from "lucide-react";
import { Badge, Button, Dialog, cn } from "@/components/ui";
import { resolveSelectedAddress } from "@/lib/address-selection";
import type { Address } from "@/types/checkout";

export interface AddressSelectCardProps {
  addresses: Address[];
  selectedAddressId: string;
  restaurantCity?: string | null;
  cityMismatch?: boolean;
  onSelectAddress: (addressId: string) => void;
  onManageAddresses: () => void;
}

export function AddressSelectCard({
  addresses,
  selectedAddressId,
  restaurantCity,
  cityMismatch = false,
  onSelectAddress,
  onManageAddresses,
}: AddressSelectCardProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const selectedAddress = resolveSelectedAddress(addresses, selectedAddressId);
  const hasStaleSelection = Boolean(selectedAddressId.trim() && !selectedAddress);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-base font-bold text-charcoal md:text-lg">
          Delivery address
        </h2>
        {addresses.length > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              addresses.length > 1 ? setPickerOpen(true) : onManageAddresses()
            }
          >
            {addresses.length > 1 ? "Change address" : "Manage address"}
          </Button>
        ) : null}
      </div>

      {!selectedAddress ? (
        <div
          className={cn(
            "rounded-[14px] border p-4 md:rounded-[16px] md:p-5",
            hasStaleSelection
              ? "border-danger-border bg-danger-bg/60"
              : "border-warning-border bg-warning-bg"
          )}
        >
          <div className="flex items-start gap-3">
            {hasStaleSelection ? (
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-danger-fg"
                aria-hidden="true"
              />
            ) : (
              <MapPin
                className="mt-0.5 h-5 w-5 shrink-0 text-warning-fg"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-heading text-sm font-bold text-charcoal md:text-base">
                {hasStaleSelection
                  ? "Selected delivery address is unavailable"
                  : "No delivery address selected"}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-secondary md:text-sm">
                {hasStaleSelection
                  ? "Please select a valid saved delivery address before verifying your order."
                  : "Add or select a saved delivery address before verifying your order."}
              </p>
              <Button
                variant="primary"
                size="sm"
                className="mt-3"
                onClick={() =>
                  addresses.length > 0 ? setPickerOpen(true) : onManageAddresses()
                }
              >
                {addresses.length > 0 ? "Select address" : "Add address"}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "rounded-[14px] border p-3.5 md:rounded-[16px] md:p-4",
            cityMismatch
              ? "border-danger-border bg-danger-bg/60"
              : "border-forest bg-success-bg"
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5 md:gap-3">
              <MapPin
                className={cn(
                  "mt-0.5 h-4 w-4 shrink-0",
                  cityMismatch ? "text-danger-fg" : "text-forest"
                )}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-heading text-sm font-bold text-charcoal md:text-base">
                    {selectedAddress.label || "Saved address"}
                  </p>
                  <Badge tone="lime">Selected</Badge>
                  {selectedAddress.is_default ? (
                    <Badge tone="neutral">Default</Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-secondary md:mt-1 md:text-sm">
                  {selectedAddress.address_line}, {selectedAddress.city},{" "}
                  {selectedAddress.state} - {selectedAddress.postal_code}
                </p>
              </div>
            </div>

            {cityMismatch ? (
              <span
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-danger-fg text-canvas md:h-7 md:w-7"
                aria-hidden="true"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
              </span>
            ) : (
              <span
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest text-lime md:h-7 md:w-7"
                aria-hidden="true"
              >
                <Check className="h-3.5 w-3.5 md:h-4 md:w-4" />
              </span>
            )}
          </div>

          {cityMismatch && restaurantCity ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-[10px] border border-danger-border bg-surface/90 p-2.5 text-xs leading-relaxed text-danger-fg"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold">
                  Delivery city doesn&apos;t match this restaurant
                </p>
                <p className="mt-0.5">
                  This restaurant is in <strong>{restaurantCity}</strong>, but
                  your selected address is in{" "}
                  <strong>{selectedAddress.city}</strong>. Select a{" "}
                  {restaurantCity} address to continue checkout.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <Dialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Delivery address"
        description="Choose a saved address for this order preview."
        footer={
          <>
            <Button variant="outline" onClick={() => setPickerOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setPickerOpen(false);
                onManageAddresses();
              }}
            >
              Add new address
            </Button>
          </>
        }
      >
        <div role="radiogroup" aria-label="Saved delivery addresses" className="space-y-2.5">
          {addresses.map((address) => {
            const isSelected = address.id === selectedAddress?.id;

            return (
              <button
                key={address.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  onSelectAddress(address.id);
                  setPickerOpen(false);
                }}
                className={cn(
                  "flex w-full items-start justify-between gap-3 rounded-[16px] border p-4 text-left transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
                  isSelected
                    ? "border-forest bg-success-bg"
                    : "border-border-subtle bg-surface hover:bg-subtle"
                )}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-heading text-sm font-bold text-charcoal">
                      {address.label || "Saved address"}
                    </span>
                    {isSelected ? <Badge tone="lime">Selected</Badge> : null}
                    {address.is_default ? (
                      <Badge tone="neutral">Default</Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">
                    {address.address_line}, {address.city}, {address.state} -{" "}
                    {address.postal_code}
                  </p>
                </div>
                {isSelected ? (
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-forest"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </Dialog>
    </div>
  );
}
