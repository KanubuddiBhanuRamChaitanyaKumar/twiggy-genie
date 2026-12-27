import { NextRequest, NextResponse } from "next/server";

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";

import { createMcpServer } from "@/lib/mcp/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

async function authenticate(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization) {
    return null;
  }

  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return null;
  }

  const token = match[1].trim();

  if (!token) {
    return null;
  }

  const { data, error } = await getSupabaseAdmin().auth.getUser(token);

  if (error || !data.user) {
    return null;
  }

  return data.user;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

function isTrustedOrigin(request: NextRequest): boolean {
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    // Non-browser MCP clients (CLI, server-to-server, curl) do not send Origin.
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") {
    return false;
  }

  if (parsedOrigin.origin === request.nextUrl.origin) {
    return true;
  }

  if (LOOPBACK_HOSTS.has(parsedOrigin.hostname)) {
    return true;
  }

  const configured = process.env.MCP_ALLOWED_ORIGINS?.trim();
  if (configured) {
    const allowedSet = new Set(
      configured
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean)
    );
    if (allowedSet.has(parsedOrigin.origin)) {
      return true;
    }
  }

  return false;
}

function untrustedOriginResponse() {
  return NextResponse.json(
    { error: "UNTRUSTED_ORIGIN" },
    { status: 403 }
  );
}

function unauthenticatedResponse() {
  return NextResponse.json(
    { error: "AUTHENTICATION_REQUIRED" },
    { status: 401 }
  );
}

function methodNotAllowedResponse() {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed in stateless MCP mode. Use POST.",
      },
      id: null,
    },
    {
      status: 405,
      headers: { Allow: "POST" },
    }
  );
}

export async function POST(request: NextRequest) {
  let server: ReturnType<typeof createMcpServer> | undefined;
  let transport: WebStandardStreamableHTTPServerTransport | undefined;

  try {
    if (!isTrustedOrigin(request)) {
      return untrustedOriginResponse();
    }

    const user = await authenticate(request);

    if (!user) {
      return unauthenticatedResponse();
    }

    // Stateless Streamable HTTP (supported in @modelcontextprotocol/sdk 1.32.3):
    // each request instantiates a fresh server & transport bound to the
    // independently verified Bearer user.id with zero cross-request state.
    server = createMcpServer(user.id);
    transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });

    await server.connect(transport);
    return await transport.handleRequest(request);
  } catch (error) {
    console.error("MCP request failed:", error);

    return NextResponse.json(
      { error: "MCP_INTERNAL_ERROR" },
      { status: 500 }
    );
  } finally {
    await transport?.close().catch(() => {});
    await server?.close().catch(() => {});
  }
}

export async function GET(request: NextRequest) {
  try {
    if (!isTrustedOrigin(request)) {
      return untrustedOriginResponse();
    }

    const user = await authenticate(request);

    if (!user) {
      return unauthenticatedResponse();
    }

    return methodNotAllowedResponse();
  } catch (error) {
    console.error("MCP request failed:", error);

    return NextResponse.json(
      { error: "MCP_INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    if (!isTrustedOrigin(request)) {
      return untrustedOriginResponse();
    }

    const user = await authenticate(request);

    if (!user) {
      return unauthenticatedResponse();
    }

    return methodNotAllowedResponse();
  } catch (error) {
    console.error("MCP request failed:", error);

    return NextResponse.json(
      { error: "MCP_INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
