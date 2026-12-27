"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  Plus,
  Store,
  Users,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { formatCurrency } from "@/lib/format";

interface GroupParticipant {
  participantId: string;
  participantName: string;
  diet: string;
  allergens: string[];
  subtotal: number;
  items: Array<{
    id: string;
    dishId: string;
    dishName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    vegType: string;
    allergens: string[];
  }>;
  safetyWarnings: string[];
}

interface GroupOrderView {
  id: string;
  isOwner: boolean;
  restaurantId: string;
  restaurantName: string;
  title: string;
  shareCode: string;
  status: "OPEN" | "SUBMITTED" | "CANCELLED";
  totalItems: number;
  subtotal: number;
  requiresConfirmation: boolean;
  confirmationReason: string | null;
  unresolvedRestrictions: string[];
  participants: GroupParticipant[];
  createdAt: string;
}

interface MenuDish {
  id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

interface GroupOrderPageClientProps {
  groupId: string;
  shareCode: string;
}

function mapFriendlyGroupError(code: string): string {
  switch (code) {
    case "AUTHENTICATION_REQUIRED":
      return "Please sign in to Twiggy Genie to view and join this group order.";
    case "GROUP_ORDER_FORBIDDEN":
      return "This share link is invalid or you do not have access to this group order.";
    case "GROUP_ORDER_NOT_FOUND":
      return "We could not find this group order. The link may be incorrect or expired.";
    case "INVALID_GROUP_ORDER_ID":
      return "This group order link is malformed.";
    case "GROUP_ORDER_CLOSED":
      return "This group order is no longer open for new items.";
    case "RESTAURANT_CLOSED":
      return "This restaurant is currently closed and cannot accept new items.";
    case "DIET_VIOLATION":
    case "JAIN_DIET_VIOLATION":
      return "That dish does not match your saved dietary preference.";
    case "ALLERGEN_VIOLATION":
      return "That dish contains an allergen excluded in your saved profile.";
    case "GROUP_ORDER_OWNER_ONLY":
      return "Only the group order owner can submit this group order.";
    case "GROUP_ORDER_SAFETY_CONFLICT":
      return "Resolve the flagged dietary/allergen warnings before submitting.";
    default:
      return code.startsWith("DIET_VIOLATION") ||
        code.startsWith("JAIN_DIET_VIOLATION") ||
        code.startsWith("ALLERGEN_VIOLATION")
        ? code
        : "Something went wrong. Please try again.";
  }
}

export function GroupOrderPageClient({
  groupId,
  shareCode,
}: GroupOrderPageClientProps) {
  const [group, setGroup] = useState<GroupOrderView | null>(null);
  const [menuDishes, setMenuDishes] = useState<MenuDish[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [participantName, setParticipantName] = useState("");
  const [qtyByDish, setQtyByDish] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    const qs = shareCode ? `?code=${encodeURIComponent(shareCode)}` : "";

    (async () => {
      try {
        const res = await fetch(
          `/api/group-orders/${encodeURIComponent(groupId)}${qs}`,
          { credentials: "same-origin", cache: "no-store" }
        );
        const json = (await res.json().catch(() => null)) as
          | { success: true; groupOrder: GroupOrderView }
          | { success?: false; error?: string }
          | null;

        if (!active) return;

        if (!res.ok || !json || !("groupOrder" in json)) {
          setGroup(null);
          setErrorCode(
            (json && "error" in json && json.error) ||
              (res.status === 401
                ? "AUTHENTICATION_REQUIRED"
                : "GROUP_ORDER_LOOKUP_FAILED")
          );
          return;
        }

        setGroup(json.groupOrder);

        const menuRes = await fetch(
          `/api/restaurants/${encodeURIComponent(json.groupOrder.restaurantId)}/menu`,
          { cache: "no-store" }
        );
        const menuJson = (await menuRes.json().catch(() => null)) as {
          dishes?: MenuDish[];
        } | null;
        if (active && menuRes.ok && Array.isArray(menuJson?.dishes)) {
          setMenuDishes(menuJson.dishes);
        }
      } catch {
        if (active) setErrorCode("NETWORK_ERROR");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [groupId, shareCode]);

  const handleAddDish = async (dishId: string) => {
    if (!group || group.status !== "OPEN") return;
    setAddingDishId(dishId);
    setActionError(null);
    setActionSuccess(null);
    const quantity = Math.max(1, Math.min(20, qtyByDish[dishId] ?? 1));
    try {
      const res = await fetch(
        `/api/group-orders/${encodeURIComponent(group.id)}/items`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dishId,
            quantity,
            ...(shareCode ? { shareCode } : {}),
            ...(participantName.trim() ? { participantName: participantName.trim() } : {}),
          }),
        }
      );
      const json = (await res.json().catch(() => null)) as
        | { success: true; groupOrder: GroupOrderView }
        | { success?: false; error?: string }
        | null;

      if (!res.ok || !json || !("groupOrder" in json)) {
        setActionError(
          mapFriendlyGroupError(
            (json && "error" in json && json.error) || "GROUP_ORDER_UPDATE_FAILED"
          )
        );
        return;
      }

      setGroup(json.groupOrder);
      setActionSuccess("Added your dish to the group order.");
    } catch {
      setActionError("Network error while adding item. Please try again.");
    } finally {
      setAddingDishId(null);
    }
  };

  const handleOwnerSubmit = async () => {
    if (!group || !group.isOwner || group.status !== "OPEN") return;
    setSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(
        `/api/group-orders/${encodeURIComponent(group.id)}/submit`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmSubmit: true }),
        }
      );
      const json = (await res.json().catch(() => null)) as
        | { success: true; groupOrder: GroupOrderView }
        | { success?: false; error?: string }
        | null;
      if (!res.ok || !json || !("groupOrder" in json)) {
        setActionError(
          mapFriendlyGroupError(
            (json && "error" in json && json.error) || "GROUP_ORDER_SUBMIT_FAILED"
          )
        );
        return;
      }
      setGroup(json.groupOrder);
      setActionSuccess("Group order submitted and locked (no payment processed).");
    } catch {
      setActionError("Network error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!group?.isOwner || !group.shareCode) return;
    const url = `${window.location.origin}/group/${group.id}?code=${encodeURIComponent(group.shareCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError("Could not copy automatically — copy the URL from your address bar.");
    }
  };

  return (
    <main className="min-h-screen bg-cream px-4 py-6 text-charcoal sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3.5 py-2 text-xs font-semibold text-forest transition hover:bg-subtle sm:text-sm"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Twiggy Genie
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest">
            <Users className="h-4 w-4" aria-hidden="true" />
            Group order
          </span>
        </div>

        {loading ? (
          <Card padding="lg" className="flex items-center justify-center gap-3 py-14 text-sm text-secondary">
            <Loader2 className="h-5 w-5 animate-spin text-forest" aria-hidden="true" />
            Loading group order details...
          </Card>
        ) : errorCode ? (
          <Card padding="lg" className="space-y-4">
            <div className="flex items-start gap-3">
              {errorCode === "AUTHENTICATION_REQUIRED" ? (
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-forest" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger-fg" aria-hidden="true" />
              )}
              <div>
                <h1 className="font-heading text-xl font-bold text-charcoal">
                  {errorCode === "AUTHENTICATION_REQUIRED"
                    ? "Sign in required"
                    : "Group order unavailable"}
                </h1>
                <p className="mt-1 text-sm text-secondary">
                  {mapFriendlyGroupError(errorCode)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/"
                className="inline-flex items-center rounded-[12px] bg-forest px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
              >
                {errorCode === "AUTHENTICATION_REQUIRED" ? "Go to sign in" : "Browse restaurants"}
              </Link>
            </div>
          </Card>
        ) : group ? (
          <>
            <Card padding="lg" className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={group.status === "OPEN" ? "lime" : "neutral"}>
                      {group.status}
                    </Badge>
                    <Badge tone="neutral">
                      {group.isOwner ? "Owner" : "Participant"}
                    </Badge>
                  </div>
                  <h1 className="mt-2 font-heading text-2xl font-bold text-charcoal sm:text-3xl">
                    {group.title}
                  </h1>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-secondary">
                    <Store className="h-4 w-4 text-forest" aria-hidden="true" />
                    {group.restaurantName} · {group.totalItems}{" "}
                    {group.totalItems === 1 ? "item" : "items"} · Subtotal{" "}
                    <strong className="text-charcoal tabular-nums">
                      {formatCurrency(group.subtotal)}
                    </strong>
                  </p>
                </div>

                {group.isOwner && group.shareCode ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopyShareLink}
                    leadingIcon={
                      copied ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )
                    }
                  >
                    {copied ? "Link copied" : "Copy share link"}
                  </Button>
                ) : null}
              </div>

              {group.status !== "OPEN" ? (
                <div
                  role="status"
                  className="rounded-[12px] border border-border-subtle bg-subtle px-3.5 py-2.5 text-sm text-secondary"
                >
                  This group order is <strong>{group.status}</strong> and no longer accepts new items.
                </div>
              ) : null}

              {group.unresolvedRestrictions.length > 0 ? (
                <div
                  role="alert"
                  className="rounded-[12px] border border-warning-border bg-warning-bg p-3.5 text-sm text-warning-fg"
                >
                  <p className="font-semibold">Dietary / allergen warnings</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs sm:text-sm">
                    {group.unresolvedRestrictions.map((warn, idx) => (
                      <li key={idx}>{warn}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {actionError ? (
                <div
                  role="alert"
                  className="rounded-[12px] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger-fg"
                >
                  {actionError}
                </div>
              ) : null}

              {actionSuccess ? (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-[12px] border border-success-border bg-success-bg px-3.5 py-2.5 text-sm text-forest"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{actionSuccess}</span>
                </div>
              ) : null}

              {group.isOwner && group.status === "OPEN" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
                  <p className="text-xs text-secondary">
                    Only the owner can submit this group order. Submission locks contributions (simulated checkout — no payment collected).
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={submitting}
                    disabled={
                      group.totalItems === 0 ||
                      group.unresolvedRestrictions.length > 0
                    }
                    onClick={handleOwnerSubmit}
                  >
                    Submit group order
                  </Button>
                </div>
              ) : null}
            </Card>

            <Card padding="lg" className="space-y-3">
              <h2 className="font-heading text-lg font-bold text-charcoal">
                Participant contributions
              </h2>
              {group.participants.length === 0 ? (
                <p className="text-sm text-secondary">
                  No items added yet. Pick a dish below to contribute to this group order.
                </p>
              ) : (
                <div className="space-y-3">
                  {group.participants.map((p) => (
                    <div
                      key={p.participantId}
                      className="rounded-[14px] border border-border-subtle bg-subtle p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-charcoal">
                            {p.participantName}
                          </span>
                          <Badge tone="neutral">{p.diet}</Badge>
                        </div>
                        <span className="text-sm font-semibold text-forest tabular-nums">
                          {formatCurrency(p.subtotal)}
                        </span>
                      </div>
                      <ul className="mt-2 divide-y divide-border-subtle text-sm">
                        {p.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 py-1.5"
                          >
                            <span className="min-w-0 truncate text-charcoal">
                              {item.dishName} × {item.quantity}
                            </span>
                            <span className="shrink-0 tabular-nums text-secondary">
                              {formatCurrency(item.lineTotal)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {group.status === "OPEN" ? (
              <Card padding="lg" className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="font-heading text-lg font-bold text-charcoal">
                      Add dishes from {group.restaurantName}
                    </h2>
                    <p className="mt-0.5 text-xs text-secondary">
                      Your saved dietary and allergen rules are enforced server-side when you add an item.
                    </p>
                  </div>
                  <label className="block text-xs font-medium text-secondary">
                    Display name (optional)
                    <input
                      type="text"
                      maxLength={60}
                      value={participantName}
                      onChange={(e) => setParticipantName(e.target.value)}
                      placeholder="Your name"
                      className="mt-1 block w-full rounded-[10px] border border-border-subtle bg-surface px-3 py-1.5 text-sm text-charcoal outline-none focus:border-forest sm:w-44"
                    />
                  </label>
                </div>

                {menuDishes.length === 0 ? (
                  <p className="text-sm text-secondary">
                    Menu items are currently unavailable for this restaurant.
                  </p>
                ) : (
                  <ul className="divide-y divide-border-subtle">
                    {menuDishes.map((dish) => {
                      const qty = qtyByDish[dish.id] ?? 1;
                      return (
                        <li
                          key={dish.id}
                          className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-charcoal">
                                {dish.name}
                              </span>
                              <Badge
                                tone={
                                  dish.veg_type === "veg"
                                    ? "lime"
                                    : dish.veg_type === "egg"
                                      ? "neutral"
                                      : "danger"
                                }
                              >
                                {dish.veg_type}
                              </Badge>
                              {dish.jain_friendly ? (
                                <Badge tone="lime">Jain</Badge>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-xs text-secondary">
                              {formatCurrency(dish.price)} · {dish.prep_minutes} min · Rating {dish.rating}
                              {dish.allergens.length > 0
                                ? ` · Allergens: ${dish.allergens.join(", ")}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <select
                              aria-label={`Quantity for ${dish.name}`}
                              value={qty}
                              onChange={(e) =>
                                setQtyByDish((prev) => ({
                                  ...prev,
                                  [dish.id]: Number(e.target.value),
                                }))
                              }
                              className="rounded-[10px] border border-border-subtle bg-surface px-2.5 py-1.5 text-sm text-charcoal"
                            >
                              {[1, 2, 3, 4, 5].map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                            <Button
                              variant="outline"
                              size="sm"
                              isLoading={addingDishId === dish.id}
                              onClick={() => handleAddDish(dish.id)}
                              leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                            >
                              Add
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            ) : null}
          </>
        ) : null}
      </div>
    </main>
  );
}
