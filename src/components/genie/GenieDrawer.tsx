"use client";

import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Info,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Badge, Button, IconButton, Toast, cn } from "@/components/ui";
import { ApiError, formatUserError } from "@/lib/errors";
import { formatCurrency } from "@/lib/format";
import type { Address, OrderPreview } from "@/types/checkout";
import type {
  GenieActiveCartHint,
  GenieChatResponse,
  GenieMessage,
  GeniePendingApproval,
  GenieSessionMemory,
  GenieStatusResponse,
  GenieStreamEvent,
  GenieToolEvent,
} from "@/types/genie";
import { GenieMessageText } from "./GenieMessageText";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

interface SpeechWindowLike extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface LiveOrderSnapshot {
  orderId: string;
  status: string;
  estimatedDelivery: string | null;
  terminal: boolean;
  checkedAt: string;
}

interface ContextBannerState {
  mealLabel: string;
  guidance: string;
  weatherText: string | null;
}

interface GroupOrderSummaryItem {
  id: string;
  restaurantId: string;
  restaurantName?: string;
  title: string;
  shareCode: string;
  shareUrl?: string;
  status: string;
  totalItems?: number;
  subtotal?: number;
  unresolvedRestrictions?: string[];
  participants?: Array<{
    participantId: string;
    participantName: string;
    subtotal: number;
    safetyWarnings: string[];
    items: Array<{ id: string; dishName: string; quantity: number }>;
  }>;
}

export interface GenieDrawerHandle {
  openGroupOrder: (restaurantId?: string) => void;
}

export interface GenieDrawerProps {
  drawerRef?: Ref<GenieDrawerHandle>;
  city: string;
  addresses: Address[];
  selectedAddressId: string;
  activeCart?: GenieActiveCartHint;
  onCartChanged: () => Promise<void> | void;
  onOrderPreviewReady: (preview: OrderPreview) => void;
  onOpenCheckout: () => void;
  onManageAddresses?: () => void;
  onTrackOrder: (orderId: string) => Promise<void> | void;
  onOrderCancelled: (orderId: string) => Promise<void> | void;
}

type CartUpdateSuccess = {
  restaurantName: string;
  itemName: string;
  quantity: number;
  subtotal: number | null;
};

type ConversationEntry = {
  id: string;
  role: "user" | "assistant";
  text: string;
  toolEvents?: GenieToolEvent[];
  orderPreview?: OrderPreview | null;
  pendingApprovals?: GeniePendingApproval[];
  cartSuccess?: CartUpdateSuccess;
  infoNotice?: string;
};

const MAX_USER_MESSAGE_CHARS = 2000;
const MAX_ASSISTANT_MESSAGE_CHARS = 12000;

const QUICK_PROMPTS = [
  "Find top-rated South Indian restaurants open now",
  "Show me what is currently in my cart",
  "Suggest veg dishes under ₹250 from a nearby spot",
];

function formatFriendlyToolStatus(event: GenieToolEvent): string {
  if (event.status === "approval_required") {
    if (event.name === "add_to_cart") {
      return "Waiting for your confirmation to replace your cart.";
    }
    if (event.name === "place_order") {
      return "Waiting for your approval to place this order.";
    }
    if (event.name === "cancel_order") {
      return "Waiting for your confirmation to cancel this order.";
    }
    return "Waiting for your confirmation.";
  }

  if (event.status === "error") {
    if (/^[A-Z][A-Z0-9_]+$/.test(event.summary.trim())) {
      return formatUserError(
        new Error(event.summary.trim()),
        "Could not complete that step. Please try again."
      );
    }
    return event.summary || "Could not complete that step. Please try again.";
  }

  return event.summary || "Done.";
}

function getLoadingStatusMessage(text: string): string {
  const lower = text.toLowerCase();
  if (/where'?s my food|order status|track|eta|any update/.test(lower))
    return "Looking up your order…";
  if (/biryani/.test(lower)) return "Finding the best biryani for you…";
  if (/dosa|idli|vada|south indian/.test(lower))
    return "Finding the best South Indian options for you…";
  if (/paneer|paratha|dal|chole|north indian|butter chicken/.test(lower))
    return "Finding the best North Indian dishes for you…";
  if (/noodle|fried rice|manchurian|chilli|chinese/.test(lower))
    return "Checking Chinese favorites for you…";
  if (/dessert|sweet|gulab|rasmalai|brownie|custard/.test(lower))
    return "Finding delicious desserts for you…";
  if (/cart|bag|basket|what did i add/.test(lower))
    return "Checking your cart…";
  if (/preview|checkout|summary|total|bill/.test(lower))
    return "Preparing your order summary…";
  if (/cancel|forget my order/.test(lower))
    return "Reviewing your cancellation request…";
  if (/let'?s get|throw .* in|grab |add /.test(lower))
    return "Checking item availability and preferences…";
  if (
    /starving|hungry|feed me|need food|want food|need dinner|need lunch|need breakfast/.test(
      lower
    ) &&
    !/\b(cart|bag|basket)\b/.test(lower)
  )
    return "Finding open restaurants for you…";
  if (
    /craving|mood for|wallet|cheap|afford|budget|what else|menu|dish|spicy|mild/.test(
      lower
    )
  )
    return "Checking menus and prices…";
  return "Finding the best options for you…";
}

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getFriendlyToolLabel(name: string): string {
  switch (name) {
    case "search_restaurants":
      return "Search restaurants";
    case "get_menu":
      return "Inspect menu";
    case "add_to_cart":
      return "Add to cart";
    case "view_cart":
      return "View cart";
    case "preview_order":
      return "Preview order";
    case "place_order":
      return "Place order approval";
    case "track_order":
      return "Track order";
    case "cancel_order":
      return "Cancel order approval";
    default:
      return name.replace(/_/g, " ");
  }
}

function parseSseBlock(block: string): { event: string; data: string } | null {
  const lines = block.split(/\r?\n/);
  let event = "message";
  const dataLines: string[] = [];
  for (const line of lines) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trim());
    }
  }
  if (dataLines.length === 0) return null;
  return { event, data: dataLines.join("\n") };
}

export function GenieDrawer({
  drawerRef,
  city,
  addresses,
  selectedAddressId,
  activeCart,
  onCartChanged,
  onOrderPreviewReady,
  onOpenCheckout,
  onManageAddresses,
  onTrackOrder,
  onOrderCancelled,
}: GenieDrawerProps) {
  const titleId = useId();
  const descriptionId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const checkedStatusRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState(
    "Finding the best options for you…"
  );
  const [error, setError] = useState("");
  const [status, setStatus] = useState<GenieStatusResponse | null>(null);
  const [entries, setEntries] = useState<ConversationEntry[]>([]);
  const [sessionMemory, setSessionMemory] = useState<
    GenieSessionMemory | undefined
  >(undefined);
  const [dismissedApprovals, setDismissedApprovals] = useState<Set<string>>(
    () => new Set()
  );
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(
    null
  );
  const [cancelledOrderIds, setCancelledOrderIds] = useState<Set<string>>(
    () => new Set()
  );
  const [replacingApprovalKey, setReplacingApprovalKey] = useState<
    string | null
  >(null);
  const replaceInFlightRef = useRef(false);

  // G1 streaming state
  const requestAbortRef = useRef<AbortController | null>(null);
  const [streamingReply, setStreamingReply] = useState("");
  const [liveToolTrace, setLiveToolTrace] = useState<
    Array<{ name: string; phase: "start" | "result"; status?: GenieToolEvent["status"]; summary: string }>
  >([]);

  // G3 live order tracking SSE state
  const [liveOrderId, setLiveOrderId] = useState<string | null>(null);
  const [liveOrder, setLiveOrder] = useState<LiveOrderSnapshot | null>(null);

  // Bonus A voice ordering state
  const [voiceListening, setVoiceListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  // Bonus C group order panel state
  const [groupPanelOpen, setGroupPanelOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("Team Lunch");
  const [groupRestaurantId, setGroupRestaurantId] = useState("");
  const [groupLoading, setGroupLoading] = useState(false);
  const [groupError, setGroupError] = useState("");
  const [activeGroup, setActiveGroup] = useState<GroupOrderSummaryItem | null>(null);
  const [groupCopied, setGroupCopied] = useState(false);

  // Bonus D time-of-day / honest weather context state
  const [contextBanner, setContextBanner] = useState<ContextBannerState | null>(null);

  useImperativeHandle(
    drawerRef,
    () => ({
      openGroupOrder(restaurantId?: string) {
        setOpen(true);
        setGroupPanelOpen(true);
        setGroupError("");
        setGroupCopied(false);
        if (restaurantId?.trim()) {
          setGroupRestaurantId(restaurantId.trim());
        }
      },
    }),
    []
  );

  const speakText = useCallback(
    (text: string) => {
      if (!speakReplies || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const plain = text
          .replace(/\*\*/g, "")
          .replace(/[#_`]/g, "")
          .slice(0, 600);
        const utterance = new SpeechSynthesisUtterance(plain);
        utterance.lang = "en-IN";
        window.speechSynthesis.speak(utterance);
      } catch {
        // Non-blocking fallback when synthesis fails.
      }
    },
    [speakReplies]
  );

  const stopGeneration = useCallback(() => {
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    setSending(false);
    setStreamingReply("");
    setLiveToolTrace([]);
  }, []);

  const closeDrawer = useCallback(() => {
    requestAbortRef.current?.abort();
    recognitionRef.current?.abort();
    setVoiceListening(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setOpen(false);
    requestAnimationFrame(() => {
      launcherRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, closeDrawer]);

  useEffect(() => {
    if (!open || checkedStatusRef.current) return;
    checkedStatusRef.current = true;

    let cancelled = false;
    async function checkStatus() {
      try {
        const response = await fetch("/api/genie", {
          credentials: "same-origin",
        });
        if (!response.ok) return;
        const data = (await response.json()) as GenieStatusResponse;
        if (!cancelled) {
          setStatus(data);
        }
      } catch {
        // Non-blocking: POST /api/genie reports exact errors when submitting.
      }
    }

    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Bonus D: Fetch IST time-of-day context and honest opt-in weather on open.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    async function loadContext() {
      try {
        const res = await fetch(
          `/api/suggestions/context?city=${encodeURIComponent(city)}`,
          { credentials: "same-origin" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          timeContext?: { label?: string; guidance?: string };
          weather?: { available?: boolean; temperatureC?: number; condition?: string };
        };
        if (cancelled || !data.timeContext?.label) return;
        const weatherText =
          data.weather?.available && typeof data.weather.temperatureC === "number"
            ? `${Math.round(data.weather.temperatureC)}°C${data.weather.condition ? ` · ${data.weather.condition}` : ""}`
            : null;
        setContextBanner({
          mealLabel: data.timeContext.label,
          guidance: data.timeContext.guidance ?? "",
          weatherText,
        });
      } catch {
        // Non-blocking context hint.
      }
    }
    void loadContext();
    return () => {
      cancelled = true;
    };
  }, [open, city]);

  // G3: Authenticated SSE subscription for real persisted order status updates.
  useEffect(() => {
    if (!open || !liveOrderId || typeof EventSource === "undefined") return;
    const source = new EventSource(`/api/orders/${encodeURIComponent(liveOrderId)}/stream`);

    const onStatus = (event: MessageEvent<string>) => {
      try {
        const snap = JSON.parse(event.data) as LiveOrderSnapshot;
        setLiveOrder(snap);
        if (snap.terminal) {
          source.close();
        }
      } catch {
        // Ignore malformed frame
      }
    };
    const onDone = () => source.close();
    const onError = () => {
      source.close();
    };

    source.addEventListener("status", onStatus as EventListener);
    source.addEventListener("done", onDone);
    source.addEventListener("error", onError);

    return () => {
      source.removeEventListener("status", onStatus as EventListener);
      source.removeEventListener("done", onDone);
      source.removeEventListener("error", onError);
      source.close();
    };
  }, [open, liveOrderId]);

  useEffect(() => {
    if (!open || !scrollRef.current) return;
    const frameId = requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
    return () => cancelAnimationFrame(frameId);
  }, [entries, sending, streamingReply, liveToolTrace, open, dismissedApprovals]);

  const sendMessage = useCallback(async function sendMessageInner(rawText: string) {
    const text = rawText.trim();
    if (!text || sending) return;

    setError("");
    setVoiceNotice("");
    setInput("");
    setStreamingReply("");
    setLiveToolTrace([]);
    const userEntry: ConversationEntry = {
      id: makeId(),
      role: "user",
      text,
    };

    const nextEntries = [...entries, userEntry];
    setEntries(nextEntries);
    setLoadingLabel(getLoadingStatusMessage(text));
    setSending(true);

    const controller = new AbortController();
    requestAbortRef.current = controller;

    const payloadMessages: GenieMessage[] = nextEntries
      .slice(-20)
      .map((entry) => ({
        role: entry.role,
        text: entry.text
          .trim()
          .slice(
            0,
            entry.role === "assistant"
              ? MAX_ASSISTANT_MESSAGE_CHARS
              : MAX_USER_MESSAGE_CHARS
          ),
      }))
      .filter((entry) => entry.text.length > 0);

    try {
      const response = await fetch("/api/genie", {
        method: "POST",
        credentials: "same-origin",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        body: JSON.stringify({
          stream: true,
          messages: payloadMessages,
          context: {
            city,
            selectedAddressId: selectedAddressId || undefined,
            addresses: addresses.slice(0, 10).map((addr) => ({
              id: addr.id,
              label: addr.label,
              city: addr.city,
              isDefault: Boolean(addr.is_default),
            })),
            activeCart:
              activeCart && activeCart.itemCount > 0 ? activeCart : undefined,
            sessionMemory,
          },
        }),
      });

      const contentType = response.headers.get("content-type") ?? "";
      let data: GenieChatResponse | null = null;

      if (response.ok && contentType.includes("text/event-stream") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accumulatedReply = "";
        let streamErrorCode: string | null = null;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            const parsed = parseSseBlock(block);
            if (!parsed) continue;
            let eventPayload: GenieStreamEvent | null = null;
            try {
              eventPayload = JSON.parse(parsed.data) as GenieStreamEvent;
            } catch {
              continue;
            }

            if (eventPayload.type === "status") {
              setLoadingLabel(eventPayload.message);
            } else if (eventPayload.type === "tool") {
              setLiveToolTrace((prev) => [
                ...prev.slice(-7),
                {
                  name: eventPayload.name,
                  phase: eventPayload.phase,
                  status: eventPayload.status,
                  summary: eventPayload.summary,
                },
              ]);
            } else if (eventPayload.type === "delta") {
              accumulatedReply += eventPayload.text;
              setStreamingReply(accumulatedReply);
            } else if (eventPayload.type === "done") {
              data = eventPayload.payload;
            } else if (eventPayload.type === "error") {
              streamErrorCode = eventPayload.error;
            }
          }
        }

        if (streamErrorCode) {
          if (streamErrorCode === "GENIE_NOT_CONFIGURED") {
            setStatus((current) => ({
              configured: false,
              model: current?.model ?? "gemini-3.5-flash-lite",
            }));
          }
          throw new ApiError(streamErrorCode, 502);
        }
        if (!data) {
          throw new ApiError("GENIE_STREAM_INTERRUPTED", 502);
        }
      } else {
        const json = (await response.json().catch(() => ({}))) as
          | GenieChatResponse
          | { success?: false; error?: string };

        if (!response.ok || !("reply" in json)) {
          const code =
            "error" in json && typeof json.error === "string"
              ? json.error
              : `Request failed (${response.status})`;
          if (code === "GENIE_NOT_CONFIGURED") {
            setStatus((current) => ({
              configured: false,
              model: current?.model ?? "gemini-3.5-flash-lite",
            }));
          }
          throw new ApiError(code, response.status);
        }
        data = json;
      }

      setStatus({ configured: true, model: data.model });
      if (data.sessionMemory) {
        setSessionMemory(data.sessionMemory);
      }
      setEntries((current) => [
        ...current,
        {
          id: makeId(),
          role: "assistant",
          text: data.reply,
          toolEvents: data.toolEvents,
          orderPreview: data.orderPreview,
          pendingApprovals: data.pendingApprovals,
        },
      ]);
      speakText(data.reply);

      if (data.cartChanged) {
        await onCartChanged();
      }
      if (data.activeOrderId) {
        setLiveOrderId(data.activeOrderId);
        await onTrackOrder(data.activeOrderId);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setEntries((current) => [
          ...current,
          {
            id: makeId(),
            role: "assistant",
            text: "Response stopped.",
            infoNotice: "Generation stopped before completion. Your cart and orders were not changed.",
          },
        ]);
        return;
      }
      setError(
        formatUserError(
          err,
          "Twiggy Genie could not respond right now. Please try again."
        )
      );
    } finally {
      if (requestAbortRef.current === controller) {
        requestAbortRef.current = null;
      }
      setStreamingReply("");
      setLiveToolTrace([]);
      setSending(false);
    }
  }, [
    activeCart,
    addresses,
    city,
    entries,
    onCartChanged,
    onTrackOrder,
    selectedAddressId,
    sending,
    sessionMemory,
    speakText,
  ]);

  function toggleVoiceInput() {
    setVoiceNotice("");
    if (voiceListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setVoiceListening(false);
      return;
    }

    if (typeof window === "undefined") return;
    const speechWin = window as SpeechWindowLike;
    const SpeechRec =
      speechWin.SpeechRecognition ?? speechWin.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice(
        "Voice input is not supported in this browser. You can type your request below."
      );
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? "";
        if (transcript) {
          void sendMessage(transcript);
        }
      };
      recognition.onerror = (event) => {
        setVoiceListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceNotice(
            "Microphone permission denied. Enable mic access or type your message instead."
          );
        } else if (event.error !== "aborted") {
          setVoiceNotice("Could not capture voice clearly. Please try typing.");
        }
      };
      recognition.onend = () => setVoiceListening(false);
      recognitionRef.current = recognition;
      setVoiceListening(true);
      recognition.start();
    } catch {
      setVoiceListening(false);
      setVoiceNotice("Could not start voice input. Please use text instead.");
    }
  }

  async function handleCreateGroupOrder() {
    const rid =
      groupRestaurantId.trim() ||
      activeCart?.restaurantId ||
      sessionMemory?.activeRestaurantId ||
      sessionMemory?.lastRestaurants?.[0]?.id ||
      "";
    if (!rid) {
      setGroupError("Select or search a restaurant first to start a group order.");
      return;
    }
    setGroupLoading(true);
    setGroupError("");
    setGroupCopied(false);
    try {
      const res = await fetch("/api/group-orders", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: rid,
          title: groupTitle.trim() || "Group Order",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        groupOrder?: GroupOrderSummaryItem;
      };
      if (!res.ok || !json.success || !json.groupOrder) {
        throw new ApiError(json.error || "GROUP_ORDER_CREATE_FAILED", res.status);
      }
      setActiveGroup(json.groupOrder);
    } catch (err) {
      setGroupError(
        err instanceof ApiError && err.message === "GROUP_ORDERS_UNAVAILABLE"
          ? "Group orders require the latest Supabase migration to be applied."
          : formatUserError(err, "Could not create a group order right now.")
      );
    } finally {
      setGroupLoading(false);
    }
  }

  async function handleRefreshGroupOrder(groupId: string) {
    setGroupLoading(true);
    setGroupError("");
    try {
      const res = await fetch(`/api/group-orders/${encodeURIComponent(groupId)}`, {
        credentials: "same-origin",
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        groupOrder?: GroupOrderSummaryItem;
      };
      if (!res.ok || !json.success || !json.groupOrder) {
        throw new ApiError(json.error || "GROUP_ORDER_LOOKUP_FAILED", res.status);
      }
      setActiveGroup(json.groupOrder);
    } catch (err) {
      setGroupError(formatUserError(err, "Could not refresh group order."));
    } finally {
      setGroupLoading(false);
    }
  }

  async function handleSubmitGroupOrder(groupId: string) {
    setGroupLoading(true);
    setGroupError("");
    try {
      const res = await fetch(
        `/api/group-orders/${encodeURIComponent(groupId)}/submit`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmSubmit: true }),
        }
      );
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        groupOrder?: GroupOrderSummaryItem;
      };
      if (!res.ok || !json.success || !json.groupOrder) {
        throw new ApiError(json.error || "GROUP_ORDER_SUBMIT_FAILED", res.status);
      }
      setActiveGroup(json.groupOrder);
    } catch (err) {
      setGroupError(formatUserError(err, "Could not submit group order."));
    } finally {
      setGroupLoading(false);
    }
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  }

  function resetConversation() {
    requestAbortRef.current?.abort();
    setEntries([]);
    setSessionMemory(undefined);
    setLiveOrderId(null);
    setLiveOrder(null);
    setStreamingReply("");
    setLiveToolTrace([]);
    setError("");
    setVoiceNotice("");
    setDismissedApprovals(new Set());
    inputRef.current?.focus();
  }

  async function confirmCancelOrder(orderId: string, approvalKey: string) {
    if (cancellingOrderId) return;
    setCancellingOrderId(orderId);
    setError("");

    try {
      const response = await fetch(`/api/orders/${orderId}/cancel`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };

      if (!response.ok || !data.success) {
        throw new ApiError(
          data.error || "ORDER_CANCELLATION_FAILED",
          response.status
        );
      }

      setCancelledOrderIds((prev) => new Set(prev).add(orderId));
      setDismissedApprovals((prev) => new Set(prev).add(approvalKey));
      setEntries((current) => [
        ...current,
        {
          id: makeId(),
          role: "assistant",
          text: "Your order has been cancelled.",
        },
      ]);
      await onOrderCancelled(orderId);
    } catch (err) {
      setError(
        formatUserError(
          err,
          "Could not cancel this order. It may no longer be eligible for cancellation."
        )
      );
    } finally {
      setCancellingOrderId(null);
    }
  }

  async function confirmReplaceCart(
    approval: Extract<GeniePendingApproval, { type: "replace_cart" }>,
    approvalKey: string
  ) {
    if (replaceInFlightRef.current || dismissedApprovals.has(approvalKey)) {
      return;
    }

    replaceInFlightRef.current = true;
    setReplacingApprovalKey(approvalKey);
    setError("");

    try {
      const response = await fetch("/api/cart/replace", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dishId: approval.dishId,
          quantity: approval.quantity,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        cart?: {
          restaurantName?: string;
          itemCount?: number;
          subtotal?: number;
          items?: Array<{ dish_id: string; name: string; quantity: number }>;
        };
      };

      if (!response.ok || !data.success || !data.cart) {
        throw new ApiError(
          data.error || "CART_REPLACE_FAILED",
          response.status
        );
      }

      setDismissedApprovals((prev) => new Set(prev).add(approvalKey));
      await onCartChanged();

      const updatedRestaurant =
        data.cart.restaurantName || approval.targetRestaurantName;
      const updatedItem = data.cart.items?.find(
        (item) => item.dish_id === approval.dishId
      );
      const itemName = updatedItem?.name || approval.targetDishName;
      const itemQty = updatedItem?.quantity ?? approval.quantity;
      const subtotalValue =
        typeof data.cart.subtotal === "number" ? data.cart.subtotal : null;

      setEntries((current) => [
        ...current,
        {
          id: makeId(),
          role: "assistant",
          text: `Your cart has been updated! ${updatedRestaurant} — ${itemName} × ${itemQty}${
            subtotalValue !== null
              ? `, subtotal ${formatCurrency(subtotalValue)}`
              : ""
          }.`,
          cartSuccess: {
            restaurantName: updatedRestaurant,
            itemName,
            quantity: itemQty,
            subtotal: subtotalValue,
          },
        },
      ]);
    } catch (err) {
      setError(
        formatUserError(
          err,
          "Could not replace your cart right now. Your previous cart has been kept."
        )
      );
    } finally {
      replaceInFlightRef.current = false;
      setReplacingApprovalKey(null);
    }
  }

  function keepCurrentCart(approvalKey: string) {
    if (replacingApprovalKey === approvalKey) return;
    setDismissedApprovals((prev) => new Set(prev).add(approvalKey));
    setEntries((current) => [
      ...current,
      {
        id: makeId(),
        role: "assistant",
        text: "Kept your current cart unchanged.",
        infoNotice: "Kept your current cart unchanged. No items were modified.",
      },
    ]);
  }

  return (
    <>
      <div className="flex justify-end py-4 md:contents">
        <button
          ref={launcherRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Twiggy Genie AI assistant"
          aria-expanded={open}
          className={cn(
            "inline-flex min-h-12 items-center gap-2 rounded-full bg-forest px-4 py-2.5 text-sm font-semibold text-white shadow-overlay transition-colors duration-150",
            "hover:bg-forest-hover active:bg-forest-pressed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest",
            "md:fixed md:right-6 md:bottom-6 md:z-30"
          )}
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-lime text-forest"
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <span>Ask Genie</span>
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="presentation"
        >
          <div
            aria-hidden="true"
            onClick={closeDrawer}
            className="absolute inset-0 bg-[#103d2c]/40 backdrop-blur-[2px]"
          />

          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className="relative z-10 flex h-dvh w-full max-w-md flex-col border-l border-border-subtle bg-canvas shadow-overlay"
          >
            {/* Header */}
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-forest-hover bg-forest px-5 py-4 text-white">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-lime text-forest"
                >
                  <Sparkles className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="font-heading text-lg font-bold leading-6 text-white"
                  >
                    Twiggy Genie
                  </h2>
                  <p
                    id={descriptionId}
                    className="truncate text-xs text-white/80"
                  >
                    AI food assistant · Human approval required for orders
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <IconButton
                  aria-label={speakReplies ? "Disable spoken replies" : "Enable spoken replies"}
                  variant="ghost"
                  onClick={() => setSpeakReplies((prev) => !prev)}
                  className={cn(
                    "text-white hover:bg-white/10 focus-visible:outline-lime",
                    speakReplies && "bg-white/15"
                  )}
                  icon={
                    speakReplies ? (
                      <Volume2 className="h-4 w-4" />
                    ) : (
                      <VolumeX className="h-4 w-4" />
                    )
                  }
                />
                <IconButton
                  aria-label="Open group order"
                  title="Group order"
                  variant="ghost"
                  onClick={() => {
                    setGroupPanelOpen((prev) => !prev);
                    setGroupError("");
                  }}
                  className={cn(
                    "text-white hover:bg-white/10 focus-visible:outline-lime",
                    groupPanelOpen && "bg-white/15"
                  )}
                  icon={<Users className="h-4 w-4" />}
                />
                {entries.length > 0 && (
                  <IconButton
                    aria-label="Clear conversation"
                    variant="ghost"
                    onClick={resetConversation}
                    className="text-white hover:bg-white/10 focus-visible:outline-lime"
                    icon={<RotateCcw className="h-4 w-4" />}
                  />
                )}
                <IconButton
                  aria-label="Close Twiggy Genie"
                  variant="ghost"
                  onClick={closeDrawer}
                  className="text-white hover:bg-white/10 focus-visible:outline-lime"
                  icon={<X className="h-4 w-4" />}
                />
              </div>
            </header>

            {/* Live persisted order status pill (G3 SSE) */}
            {liveOrder && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-success-border bg-success-bg px-4 py-2 text-xs text-success-fg">
                <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Live order: {liveOrder.status.replace(/_/g, " ")}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLiveOrderId(null);
                    setLiveOrder(null);
                  }}
                  className="shrink-0 font-semibold underline hover:opacity-80"
                >
                  Hide
                </button>
              </div>
            )}

            {/* Inline Group Order panel (Bonus C) */}
            {groupPanelOpen && (
              <div className="shrink-0 space-y-2.5 border-b border-border-subtle bg-surface px-4 py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-heading text-sm font-bold text-charcoal">
                    Group order
                  </p>
                  <button
                    type="button"
                    onClick={() => setGroupPanelOpen(false)}
                    className="text-xs font-medium text-secondary hover:text-charcoal"
                  >
                    Close
                  </button>
                </div>
                {!activeGroup ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={groupTitle}
                        onChange={(e) => setGroupTitle(e.target.value)}
                        placeholder="Order title"
                        aria-label="Group order title"
                        className="rounded-[10px] border border-border-control bg-canvas px-2.5 py-1.5 text-xs text-charcoal"
                      />
                      <input
                        type="text"
                        value={groupRestaurantId}
                        onChange={(e) => setGroupRestaurantId(e.target.value)}
                        placeholder={
                          activeCart?.restaurantId ||
                          sessionMemory?.activeRestaurantId ||
                          "Restaurant ID (e.g. R001)"
                        }
                        aria-label="Restaurant ID for group order"
                        className="rounded-[10px] border border-border-control bg-canvas px-2.5 py-1.5 text-xs text-charcoal"
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      isLoading={groupLoading}
                      onClick={() => void handleCreateGroupOrder()}
                    >
                      Create shared cart
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-charcoal">
                        {activeGroup.title} · {activeGroup.restaurantName ?? activeGroup.restaurantId}
                      </span>
                      <Badge tone={activeGroup.status === "OPEN" ? "success" : "neutral"}>
                        {activeGroup.status}
                      </Badge>
                    </div>
                    {activeGroup.shareCode && (() => {
                      const shareCode = activeGroup.shareCode;
                      const sharePath =
                        activeGroup.shareUrl ||
                        `/group/${activeGroup.id}?code=${encodeURIComponent(shareCode)}`;
                      return (
                        <div className="flex items-center justify-between gap-2 rounded-[10px] border border-border-subtle bg-canvas px-2.5 py-1.5">
                          <span className="truncate font-mono text-[11px] text-secondary">
                            Code: {shareCode}
                          </span>
                          <div className="flex shrink-0 items-center gap-3">
                            <a
                              href={sharePath}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-forest underline underline-offset-2"
                            >
                              Open
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                const link = `${window.location.origin}${sharePath}`;
                                void navigator.clipboard?.writeText(link);
                                setGroupCopied(true);
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-forest"
                            >
                              <Copy className="h-3 w-3" />
                              {groupCopied ? "Copied" : "Copy link"}
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                    {activeGroup.unresolvedRestrictions &&
                      activeGroup.unresolvedRestrictions.length > 0 && (
                        <p className="rounded-[10px] border border-warning-border bg-warning-bg px-2.5 py-1.5 text-warning-fg">
                          Restrictions flagged: {activeGroup.unresolvedRestrictions.join("; ")}
                        </p>
                      )}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        isLoading={groupLoading}
                        onClick={() => void handleRefreshGroupOrder(activeGroup.id)}
                      >
                        Refresh
                      </Button>
                      {activeGroup.status === "OPEN" && (
                        <Button
                          size="sm"
                          variant="primary"
                          isLoading={groupLoading}
                          disabled={
                            !activeGroup.totalItems ||
                            Boolean(activeGroup.unresolvedRestrictions?.length)
                          }
                          onClick={() => void handleSubmitGroupOrder(activeGroup.id)}
                        >
                          Submit group order
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {groupError && (
                  <p className="text-xs text-danger-fg">{groupError}</p>
                )}
              </div>
            )}

            {/* Configuration warning */}
            {status?.configured === false && (
              <div className="shrink-0 border-b border-border-subtle bg-surface px-4 py-3">
                <Toast
                  tone="warning"
                  message="Twiggy Genie AI is not configured right now. Please try again later."
                />
              </div>
            )}

            {/* Conversation body */}
            <div
              ref={scrollRef}
              aria-live="polite"
              className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4"
            >
              {entries.length === 0 ? (
                <div className="space-y-4 pt-2">
                  <div className="rounded-[16px] border border-border-subtle bg-surface p-4">
                    <p className="font-heading text-base font-bold text-charcoal">
                      How can I help with your meal?
                    </p>
                    <p className="mt-1 text-sm leading-5 text-secondary">
                      I search live Twiggy Genie menus using your saved diet and
                      allergen rules. Orders are never placed or cancelled
                      without your explicit approval.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <Badge
                        tone="success"
                        icon={<ShieldCheck className="h-3.5 w-3.5" />}
                      >
                        Approval gated
                      </Badge>
                      <Badge tone="neutral">{city}</Badge>
                      {contextBanner && (
                        <Badge tone="neutral">
                          {contextBanner.mealLabel}
                          {contextBanner.weatherText
                            ? ` · ${contextBanner.weatherText}`
                            : ""}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-secondary">
                      Try asking
                    </p>
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        disabled={sending}
                        className="flex min-h-11 w-full items-center justify-between rounded-[12px] border border-border-subtle bg-surface px-3.5 py-2.5 text-left text-sm font-medium text-charcoal transition-colors hover:border-forest hover:bg-success-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span>{prompt}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                entries.map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      "flex flex-col gap-2",
                      entry.role === "user" ? "items-end" : "items-start"
                    )}
                  >
                    {entry.cartSuccess ? (
                      <div
                        role="status"
                        className="w-full rounded-[16px] border border-success-border bg-success-bg p-4 shadow-raised"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-success-fg ring-1 ring-success-border"
                          >
                            <CheckCircle2 className="h-5 w-5" />
                          </span>
                          <div className="min-w-0 flex-1 space-y-2">
                            <p className="font-heading text-base font-bold leading-5 text-success-fg">
                              Your cart has been updated!
                            </p>
                            <dl className="space-y-1 text-sm leading-5 text-charcoal">
                              <div className="flex items-baseline justify-between gap-3">
                                <dt className="text-secondary">Restaurant</dt>
                                <dd className="min-w-0 truncate font-semibold text-charcoal">
                                  {entry.cartSuccess.restaurantName}
                                </dd>
                              </div>
                              <div className="flex items-baseline justify-between gap-3">
                                <dt className="text-secondary">Item</dt>
                                <dd className="min-w-0 text-right font-semibold text-charcoal">
                                  {entry.cartSuccess.itemName} ×{" "}
                                  {entry.cartSuccess.quantity}
                                </dd>
                              </div>
                              {entry.cartSuccess.subtotal !== null && (
                                <div className="flex items-baseline justify-between gap-3 border-t border-success-border/70 pt-2">
                                  <dt className="font-medium text-secondary">
                                    Subtotal
                                  </dt>
                                  <dd className="font-heading text-base font-bold tabular-nums text-forest">
                                    {formatCurrency(entry.cartSuccess.subtotal)}
                                  </dd>
                                </div>
                              )}
                            </dl>
                          </div>
                        </div>
                      </div>
                    ) : entry.infoNotice ? (
                      <div
                        role="status"
                        className="flex w-full items-start gap-2.5 rounded-[16px] border border-border-subtle bg-surface px-4 py-3 text-sm text-secondary"
                      >
                        <Info
                          className="mt-0.5 h-4 w-4 shrink-0 text-forest"
                          aria-hidden="true"
                        />
                        <p className="leading-5">{entry.infoNotice}</p>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "max-w-[92%] rounded-[16px] px-4 py-3",
                          entry.role === "user"
                            ? "bg-forest text-white"
                            : "border border-border-subtle bg-surface text-charcoal"
                        )}
                      >
                        <GenieMessageText
                          text={entry.text}
                          isUser={entry.role === "user"}
                        />
                      </div>
                    )}

                    {entry.toolEvents &&
                      entry.toolEvents.length > 0 &&
                      (() => {
                        const hasOpenApproval = Boolean(
                          entry.pendingApprovals?.some(
                            (_, idx) =>
                              !dismissedApprovals.has(
                                `${entry.id}-approval-${idx}`
                              )
                          )
                        );
                        // Keep routine search/menu/cart pills hidden by default,
                        // but always allow inspecting the collapsible activity trace.
                        const visibleEvents = entry.toolEvents.filter(
                          (event) =>
                            (event.status === "approval_required" &&
                              hasOpenApproval) ||
                            event.status === "error"
                        );

                        return (
                          <div className="flex w-full max-w-[95%] flex-col gap-1.5">
                            {visibleEvents.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {visibleEvents.map((event, idx) => (
                                  <Badge
                                    key={`${entry.id}-tool-${idx}`}
                                    className="whitespace-normal text-left leading-4"
                                    tone={
                                      event.status === "approval_required"
                                        ? "warning"
                                        : "danger"
                                    }
                                    icon={
                                      event.status === "approval_required" ? (
                                        <ShieldCheck className="h-3 w-3" />
                                      ) : (
                                        <AlertTriangle className="h-3 w-3" />
                                      )
                                    }
                                  >
                                    {formatFriendlyToolStatus(event)}
                                  </Badge>
                                ))}
                              </div>
                            )}
                            <details className="rounded-[10px] border border-border-subtle bg-surface/80 px-2.5 py-1.5 text-[11px] text-secondary">
                              <summary className="flex cursor-pointer list-none items-center gap-1 font-medium text-secondary hover:text-charcoal">
                                <ChevronDown className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  Activity trace ({entry.toolEvents.length} step
                                  {entry.toolEvents.length === 1 ? "" : "s"})
                                </span>
                              </summary>
                              <ul className="mt-1.5 space-y-1 border-t border-border-subtle pt-1.5">
                                {entry.toolEvents.map((event, idx) => (
                                  <li
                                    key={`${entry.id}-trace-${idx}`}
                                    className="flex items-start justify-between gap-2"
                                  >
                                    <span className="font-medium text-charcoal">
                                      {getFriendlyToolLabel(event.name)}
                                    </span>
                                    <span className="text-right">
                                      {event.status === "error"
                                        ? "issue"
                                        : event.status === "approval_required"
                                          ? "needs approval"
                                          : "done"}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </details>
                          </div>
                        );
                      })()}

                    {onManageAddresses &&
                      (entry.toolEvents?.some((event) =>
                        /saved delivery addresses|delivery_city_mismatch/i.test(
                          event.summary
                        )
                      ) ||
                        /saved delivery addresses/i.test(entry.text)) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="self-start"
                          onClick={() => {
                            closeDrawer();
                            onManageAddresses();
                          }}
                        >
                          Open Account → Saved delivery addresses
                        </Button>
                      )}

                    {/* Inline Order Preview card — routes into existing human-approval flow */}
                    {entry.orderPreview && (
                      <div className="w-full rounded-[16px] border border-success-border bg-surface p-4 shadow-raised">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold tracking-[0.06em] uppercase text-forest">
                              Approval Required
                            </p>
                            <h3 className="mt-0.5 font-heading text-base font-bold text-charcoal">
                              {entry.orderPreview.restaurant}
                            </h3>
                          </div>
                          <Badge
                            tone="neutral"
                            icon={<Clock className="h-3.5 w-3.5" />}
                          >
                            {entry.orderPreview.etaMinutes} min
                          </Badge>
                        </div>

                        <ul className="mt-3 space-y-1 border-t border-border-subtle pt-3 text-sm text-secondary">
                          {entry.orderPreview.items.map((item) => (
                            <li
                              key={item.dishId}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate">
                                {item.quantity} × {item.name}
                              </span>
                              <span className="shrink-0 tabular-nums text-charcoal">
                                {formatCurrency(item.lineTotal)}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3 text-sm font-bold text-charcoal">
                          <span>Total (incl. delivery)</span>
                          <span className="tabular-nums">
                            {formatCurrency(entry.orderPreview.total)}
                          </span>
                        </div>

                        <p className="mt-1.5 text-xs text-secondary">
                          Deliver to: {entry.orderPreview.deliveryAddress}
                        </p>

                        <Button
                          variant="primary"
                          fullWidth
                          className="mt-3"
                          leadingIcon={<ShieldCheck className="h-4 w-4" />}
                          onClick={() => {
                            onOrderPreviewReady(entry.orderPreview!);
                            closeDrawer();
                          }}
                        >
                          Review &amp; approve order
                        </Button>
                      </div>
                    )}

                    {/* Explicit approval / cancel confirmation cards */}
                    {entry.pendingApprovals?.map((approval, idx) => {
                      const approvalKey = `${entry.id}-approval-${idx}`;
                      if (dismissedApprovals.has(approvalKey)) return null;

                      if (approval.type === "replace_cart") {
                        const isReplacing =
                          replacingApprovalKey === approvalKey;
                        const itemLabel = `${approval.currentItemCount} ${
                          approval.currentItemCount === 1 ? "item" : "items"
                        }`;
                        const targetLabel = `${approval.quantity} × ${approval.targetDishName}`;

                        return (
                          <div
                            key={approvalKey}
                            className="w-full shrink-0 rounded-[16px] border border-warning-border bg-surface p-4 shadow-raised"
                          >
                            <h3 className="font-heading text-base font-bold leading-6 text-charcoal">
                              Replace cart item?
                            </h3>
                            <p className="mt-1.5 text-sm leading-5 text-secondary">
                              Your cart contains {itemLabel} from{" "}
                              <strong className="font-semibold text-charcoal">
                                {approval.currentRestaurantName}
                              </strong>
                              . Replace it and add{" "}
                              <strong className="font-semibold text-charcoal">
                                {targetLabel}
                              </strong>{" "}
                              from{" "}
                              <strong className="font-semibold text-charcoal">
                                {approval.targetRestaurantName}
                              </strong>
                              ?
                            </p>

                            {approval.currentItemsSummary.length > 0 && (
                              <ul className="mt-3 space-y-1 border-t border-border-subtle pt-2.5 text-xs text-secondary">
                                {approval.currentItemsSummary.map(
                                  (line, lineIdx) => (
                                    <li
                                      key={`${approvalKey}-item-${lineIdx}`}
                                      className="truncate"
                                    >
                                      {line}
                                    </li>
                                  )
                                )}
                              </ul>
                            )}

                            <div className="mt-3 flex items-start gap-2.5 rounded-[12px] border border-warning-border bg-warning-bg p-3 text-xs text-warning-fg">
                              <AlertTriangle
                                className="mt-0.5 h-4 w-4 shrink-0"
                                aria-hidden="true"
                              />
                              <p className="leading-relaxed">
                                Your current cart from{" "}
                                <strong className="font-semibold">
                                  {approval.currentRestaurantName}
                                </strong>{" "}
                                will only be cleared if the new dish from{" "}
                                <strong className="font-semibold">
                                  {approval.targetRestaurantName}
                                </strong>{" "}
                                passes all availability and dietary checks.
                              </p>
                            </div>

                            <div className="mt-4 flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isReplacing}
                                onClick={() => keepCurrentCart(approvalKey)}
                              >
                                Keep Current Cart
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                isLoading={isReplacing}
                                disabled={isReplacing}
                                onClick={() =>
                                  void confirmReplaceCart(approval, approvalKey)
                                }
                              >
                                Replace Cart &amp; Add Item
                              </Button>
                            </div>
                          </div>
                        );
                      }

                      if (approval.type === "place_order") {
                        return (
                          <div
                            key={approvalKey}
                            className="w-full rounded-[16px] border border-warning-border bg-warning-bg p-4"
                          >
                            <p className="font-heading text-sm font-bold text-warning-fg">
                              Human approval required to place order
                            </p>
                            <p className="mt-1 text-xs leading-5 text-warning-fg">
                              {approval.reason}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="primary"
                                leadingIcon={
                                  <ShieldCheck className="h-4 w-4" />
                                }
                                onClick={() => {
                                  onOpenCheckout();
                                  closeDrawer();
                                }}
                              >
                                Open checkout review
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setDismissedApprovals((prev) =>
                                    new Set(prev).add(approvalKey)
                                  )
                                }
                              >
                                Dismiss
                              </Button>
                            </div>
                          </div>
                        );
                      }

                      const isCancelled = cancelledOrderIds.has(
                        approval.orderId
                      );

                      return (
                        <div
                          key={approvalKey}
                          className="w-full rounded-[16px] border border-danger-border bg-danger-bg p-4"
                        >
                          <p className="font-heading text-sm font-bold text-danger-fg">
                            Confirm order cancellation?
                          </p>
                          <p className="mt-1 text-xs leading-5 text-danger-fg">
                            {approval.reason}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="destructive"
                              isLoading={cancellingOrderId === approval.orderId}
                              disabled={isCancelled}
                              onClick={() =>
                                void confirmCancelOrder(
                                  approval.orderId,
                                  approvalKey
                                )
                              }
                            >
                              {isCancelled ? "Cancelled" : "Confirm cancel"}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={cancellingOrderId === approval.orderId}
                              onClick={() =>
                                setDismissedApprovals((prev) =>
                                  new Set(prev).add(approvalKey)
                                )
                              }
                            >
                              Keep order
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}

              {sending && (
                <div className="space-y-2">
                  {liveToolTrace.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {liveToolTrace
                        .filter((t) => t.phase === "result" || t === liveToolTrace[liveToolTrace.length - 1])
                        .slice(-3)
                        .map((item, idx) => (
                          <Badge
                            key={`live-tool-${idx}`}
                            tone={
                              item.status === "error"
                                ? "danger"
                                : item.status === "approval_required"
                                  ? "warning"
                                  : "neutral"
                            }
                          >
                            {getFriendlyToolLabel(item.name)}
                            {item.phase === "start" ? "…" : ` · ${item.status ?? "ok"}`}
                          </Badge>
                        ))}
                    </div>
                  )}
                  {streamingReply ? (
                    <div className="max-w-[92%] rounded-[16px] border border-border-subtle bg-surface px-4 py-3 text-charcoal">
                      <GenieMessageText text={streamingReply} isUser={false} />
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-sm text-secondary">
                      <span className="inline-flex items-center gap-2">
                        <Loader2
                          className="h-4 w-4 animate-spin text-forest"
                          aria-hidden="true"
                        />
                        <span>{loadingLabel}</span>
                      </span>
                      <button
                        type="button"
                        onClick={stopGeneration}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-charcoal hover:underline"
                      >
                        <Square className="h-3 w-3" aria-hidden="true" />
                        Stop
                      </button>
                    </div>
                  )}
                </div>
              )}

              {voiceNotice && (
                <Toast
                  tone="warning"
                  message={voiceNotice}
                  onDismiss={() => setVoiceNotice("")}
                />
              )}

              {error && (
                <Toast
                  tone="error"
                  message={error}
                  onDismiss={() => setError("")}
                />
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void sendMessage(input);
              }}
              className="shrink-0 border-t border-border-subtle bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
            >
              <div className="flex items-end gap-2">
                <label htmlFor="genie-message-input" className="sr-only">
                  Ask Twiggy Genie
                </label>
                <textarea
                  id="genie-message-input"
                  ref={inputRef}
                  rows={2}
                  maxLength={2000}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  placeholder="Ask for restaurants, veg dishes, cart status…"
                  className="min-h-12 flex-1 resize-none rounded-[12px] border border-border-control bg-surface px-3.5 py-2.5 text-sm text-charcoal placeholder:text-secondary focus:border-forest focus:outline-2 focus:outline-offset-0 focus:outline-forest"
                />
                <IconButton
                  type="button"
                  variant="outline"
                  aria-label={voiceListening ? "Stop voice input" : "Start voice input"}
                  onClick={toggleVoiceInput}
                  disabled={sending}
                  className={cn(
                    voiceListening &&
                      "animate-pulse border-forest bg-forest text-white hover:bg-forest-hover"
                  )}
                  icon={
                    voiceListening ? (
                      <MicOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Mic className="h-4 w-4" aria-hidden="true" />
                    )
                  }
                />
                {sending ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={stopGeneration}
                    aria-label="Stop generating response"
                    className="px-3.5"
                  >
                    <Square className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={!input.trim()}
                    aria-label="Send message to Twiggy Genie"
                    className="px-3.5"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
              <p className="mt-1.5 text-[11px] text-secondary">
                Enter to send · Shift+Enter for newline · Orders always require
                your approval.
              </p>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
