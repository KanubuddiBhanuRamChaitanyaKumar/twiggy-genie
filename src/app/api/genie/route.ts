import { NextResponse } from "next/server";
import { z } from "zod";
import { getGeminiConfig, runGeminiAgent } from "@/lib/ai/gemini-agent";
import { requireUser } from "@/lib/domain/auth.service";
import {
  consumeGenieRateLimit,
  GenieRateLimitUnavailableError,
} from "@/lib/domain/genie-rate-limit.service";
import type { GenieStreamEvent } from "@/types/genie";

const MAX_USER_MESSAGE_CHARS = 2000;
const MAX_ASSISTANT_MESSAGE_CHARS = 12000;

const genieMessageSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("user"),
    text: z.string().trim().min(1).max(MAX_USER_MESSAGE_CHARS),
  }),
  z.object({
    role: z.literal("assistant"),
    text: z.string().trim().min(1).max(MAX_ASSISTANT_MESSAGE_CHARS),
  }),
]);

const genieRequestSchema = z.object({
  messages: z.array(genieMessageSchema).min(1).max(20),
  stream: z.boolean().optional(),
  context: z
    .object({
      city: z.string().trim().min(1).max(60).optional(),
      selectedAddressId: z.string().uuid().optional(),
      addresses: z
        .array(
          z.object({
            id: z.string().uuid(),
            label: z.string().max(60).nullable(),
            city: z.string().max(60),
            isDefault: z.boolean(),
          })
        )
        .max(10)
        .optional(),
      activeCart: z
        .object({
          restaurantId: z.string().trim().min(1).max(20),
          restaurantName: z.string().trim().min(1).max(120),
          restaurantCity: z.string().trim().min(1).max(60).optional(),
          itemCount: z.number().int().positive().max(500),
        })
        .optional(),
      sessionMemory: z
        .object({
          lastRestaurants: z
            .array(
              z.object({
                id: z.string().max(20),
                name: z.string().max(120),
                city: z.string().max(60),
                cuisine: z.string().max(60),
                rating: z.number().min(0).max(5),
                priceBand: z.number().min(1).max(4),
                isOpen: z.boolean(),
              })
            )
            .max(10)
            .optional(),
          lastDishes: z
            .array(
              z.object({
                id: z.string().max(20),
                restaurantId: z.string().max(20),
                restaurantName: z.string().max(120),
                name: z.string().max(160),
                price: z.number().nonnegative(),
                rating: z.number().min(0).max(5),
                spiceLevel: z.number().min(0).max(5),
                vegType: z.string().max(20),
                jainFriendly: z.boolean(),
                prepMinutes: z.number().nonnegative(),
              })
            )
            .max(30)
            .optional(),
          activeRestaurantId: z.string().max(20).optional(),
          activeRestaurantName: z.string().max(120).optional(),
          activeDishId: z.string().max(20).optional(),
          activeDishName: z.string().max(160).optional(),
          lastListKind: z.enum(["restaurants", "dishes"]).optional(),
          activeOrderId: z.string().uuid().optional(),
        })
        .optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    await requireUser();
    const { configured, model } = getGeminiConfig();

    return NextResponse.json({
      configured,
      model,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "AUTHENTICATION_REQUIRED";

    if (message.includes("AUTHENTICATION_REQUIRED")) {
      return NextResponse.json(
        { error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }

    return NextResponse.json(
      { error: "GENIE_STATUS_FAILED" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const rateLimit = await consumeGenieRateLimit(user.id);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, error: "GENIE_RATE_LIMITED" },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = genieRequestSchema.safeParse(body);

    if (!parsed.success) {
      const issuePaths = parsed.error.issues.map(
        (issue) => issue.path.join(".") || "(root)"
      );
      console.warn("INVALID_GENIE_REQUEST:", issuePaths);

      return NextResponse.json(
        { success: false, error: "INVALID_GENIE_REQUEST" },
        { status: 400 }
      );
    }

    const lastMessage = parsed.data.messages[parsed.data.messages.length - 1];
    if (!lastMessage || lastMessage.role !== "user") {
      return NextResponse.json(
        { success: false, error: "INVALID_GENIE_REQUEST" },
        { status: 400 }
      );
    }

    const wantsStream =
      parsed.data.stream === true ||
      Boolean(request.headers.get("accept")?.includes("text/event-stream"));

    if (wantsStream) {
      const encoder = new TextEncoder();
      const formatSse = (event: string, data: unknown) =>
        encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let closed = false;
          const safeEnqueue = (chunk: Uint8Array) => {
            if (closed || request.signal.aborted) return;
            try {
              controller.enqueue(chunk);
            } catch {
              closed = true;
            }
          };
          const safeClose = () => {
            if (closed) return;
            closed = true;
            try {
              controller.close();
            } catch {
              // Already closed by abort.
            }
          };

          const onAbort = () => safeClose();
          request.signal.addEventListener("abort", onAbort, { once: true });

          try {
            const result = await runGeminiAgent({
              userId: user.id,
              messages: parsed.data.messages,
              context: parsed.data.context,
              onEvent: (evt: GenieStreamEvent) => {
                if (evt.type === "status") {
                  safeEnqueue(formatSse("status", evt));
                } else if (evt.type === "tool") {
                  safeEnqueue(formatSse("tool", evt));
                } else if (evt.type === "delta") {
                  safeEnqueue(formatSse("delta", evt));
                }
              },
            });

            safeEnqueue(
              formatSse("done", {
                type: "done",
                payload: {
                  success: true,
                  ...result,
                },
              })
            );
          } catch (err) {
            const rawCode =
              err instanceof Error ? err.message : "GENIE_PROVIDER_ERROR";
            const safeCode =
              rawCode === "GENIE_NOT_CONFIGURED" ||
              rawCode === "GENIE_RATE_LIMITED" ||
              rawCode === "GENIE_TIMEOUT" ||
              rawCode === "GENIE_PROVIDER_AUTH_FAILED"
                ? rawCode
                : "GENIE_PROVIDER_ERROR";
            safeEnqueue(
              formatSse("error", { type: "error", error: safeCode })
            );
          } finally {
            request.signal.removeEventListener("abort", onAbort);
            safeClose();
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-store, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
      });
    }

    const result = await runGeminiAgent({
      userId: user.id,
      messages: parsed.data.messages,
      context: parsed.data.context,
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    if (error instanceof GenieRateLimitUnavailableError) {
      return NextResponse.json(
        { success: false, error: "GENIE_RATE_LIMIT_UNAVAILABLE" },
        { status: 503 }
      );
    }

    const message =
      error instanceof Error ? error.message : "GENIE_PROVIDER_ERROR";

    if (message.includes("AUTHENTICATION_REQUIRED")) {
      return NextResponse.json(
        { success: false, error: "AUTHENTICATION_REQUIRED" },
        { status: 401 }
      );
    }

    if (message === "GENIE_NOT_CONFIGURED") {
      return NextResponse.json(
        { success: false, error: "GENIE_NOT_CONFIGURED" },
        { status: 503 }
      );
    }

    if (message === "GENIE_RATE_LIMITED") {
      return NextResponse.json(
        { success: false, error: "GENIE_RATE_LIMITED" },
        { status: 429 }
      );
    }

    if (message === "GENIE_TIMEOUT") {
      return NextResponse.json(
        { success: false, error: "GENIE_TIMEOUT" },
        { status: 504 }
      );
    }

    if (message === "GENIE_PROVIDER_AUTH_FAILED") {
      return NextResponse.json(
        { success: false, error: "GENIE_PROVIDER_AUTH_FAILED" },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { success: false, error: "GENIE_PROVIDER_ERROR" },
      { status: 502 }
    );
  }
}
