"use client";

import { useState } from "react";
import { Check, MapPin } from "lucide-react";
import { Badge, Button, Dialog, cn } from "@/components/ui";
import type { Address } from "@/types/checkout";

export interface AddressSelectCardProps {
  addresses: Address[];
  selectedAddressId: string;
  onSelectAddress: (addressId: string) => void;
  onManageAddresses: () => void;
}

export function AddressSelectCard({
  addresses,
  selectedAddressId,
  onSelectAddress,
  onManageAddresses,
}: AddressSelectCardProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const selectedAddress =
    addresses.find((address) => address.id === selectedAddressId) ??
    addresses.find((address) => address.is_default) ??
    addresses[0] ??
    null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-bold text-charcoal">
          Delivery address
        </h2>
        {addresses.length > 1 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPickerOpen(true)}
          >
            Change address
          </Button>
        ) : addresses.length === 1 ? (
          <Button variant="outline" size="sm" onClick={onManageAddresses}>
            Manage addresses
          </Button>
        ) : null}
      </div>

      {!selectedAddress ? (
        <div className="rounded-[16px] border border-warning-border bg-warning-bg p-5">
          <div className="flex items-start gap-3">
            <MapPin
              className="mt-0.5 h-5 w-5 shrink-0 text-warning-fg"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-heading text-base font-bold text-charcoal">
                No delivery address selected
              </p>
              <p className="mt-1 text-sm text-secondary">
                Add a saved delivery address in your Account before reviewing
                your order preview.
              </p>
              <Button
                variant="primary"
                size="sm"
                className="mt-4"
                onClick={onManageAddresses}
              >
                Add address
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-[16px] border border-forest bg-success-bg p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <MapPin
                className="mt-0.5 h-4 w-4 shrink-0 text-forest"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-heading text-base font-bold text-charcoal">
                    {selectedAddress.label || "Saved address"}
                  </p>
                  {selectedAddress.is_default ? (
                    <Badge tone="lime">Default</Badge>
                  ) : null}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-secondary">
                  {selectedAddress.address_line}, {selectedAddress.city},{" "}
                  {selectedAddress.state} - {selectedAddress.postal_code}
                </p>
              </div>
            </div>

            <span
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest text-lime"
              aria-hidden="true"
            >
              <Check className="h-4 w-4" />
            </span>
          </div>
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
