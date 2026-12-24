import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const EXPECTED_TOOLS = [
  "add_to_cart",
  "cancel_order",
  "get_menu",
  "place_order",
  "preview_order",
  "search_restaurants",
  "track_order",
  "view_cart",
];

const endpoint = process.env.MCP_INSPECTOR_URL?.trim();
const bearerToken = process.env.MCP_INSPECTOR_BEARER_TOKEN?.trim();

if (!endpoint || !bearerToken) {
  console.error(
    "MCP_INSPECTOR_CONFIG_REQUIRED: Set MCP_INSPECTOR_URL and a short-lived MCP_INSPECTOR_BEARER_TOKEN."
  );
  process.exitCode = 1;
} else {
  let parsedEndpoint;
  try {
    parsedEndpoint = new URL(endpoint);
  } catch {
    console.error("MCP_INSPECTOR_INVALID_URL: Provide an absolute HTTP(S) MCP endpoint URL.");
    process.exitCode = 1;
  }

  if (
    parsedEndpoint &&
    (parsedEndpoint.protocol !== "https:" ||
      parsedEndpoint.username ||
      parsedEndpoint.password ||
      parsedEndpoint.search ||
      parsedEndpoint.hash)
  ) {
    console.error("MCP_INSPECTOR_INVALID_URL: Use a clean HTTPS MCP endpoint URL without embedded credentials or query data.");
    process.exitCode = 1;
  }

  if (!process.exitCode) {
    const inspectorLauncher = fileURLToPath(
      new URL(
        "../node_modules/@modelcontextprotocol/inspector/clients/launcher/build/index.js",
        import.meta.url
      )
    );
    const inspectorArgs = [
      "--cli",
      "--server-url",
      endpoint,
      "--transport",
      "http",
      "--header",
      `Authorization: Bearer ${bearerToken}`,
      "--method",
      "tools/list",
      "--strict",
      "--format",
      "json",
      "--quiet",
    ];

    const result = await new Promise((resolve) => {
      const child = spawn(process.execPath, [inspectorLauncher, ...inspectorArgs], {
        env: {
          ...process.env,
          MCP_AUTO_OPEN_ENABLED: "false",
          MCP_INSPECTOR_SECRET_STORE: "memory",
          MCP_INSPECTOR_PERSIST_TOKENS: "none",
        },
        stdio: ["ignore", "pipe", "pipe"],
        shell: false,
      });
      const stdout = [];

      child.stdout.on("data", (chunk) => stdout.push(chunk));
      child.once("error", (error) => resolve({ error, stdout: "" }));
      child.once("close", (code) =>
        resolve({
          code,
          stdout: Buffer.concat(stdout).toString("utf8"),
        })
      );
    });

    if ("error" in result) {
      console.error("MCP Inspector could not start. Ensure dependencies are installed with npm ci.");
      process.exitCode = 1;
    } else if (result.code !== 0) {
      // Do not echo Inspector diagnostics: they may contain deployment details.
      console.error("MCP Inspector could not complete the read-only schema probe.");
      process.exitCode = result.code || 1;
    } else {
      let payload;
      try {
        payload = JSON.parse(result.stdout);
      } catch {
        console.error("MCP Inspector returned an unreadable tools/list response.");
        process.exitCode = 1;
      }

      const toolNames = Array.isArray(payload?.result?.tools)
        ? payload.result.tools
            .map((tool) => tool?.name)
            .filter((name) => typeof name === "string")
            .sort()
        : [];

      if (!process.exitCode) {
        const expected = [...EXPECTED_TOOLS].sort();
        const sameContract =
          toolNames.length === expected.length &&
          toolNames.every((name, index) => name === expected[index]);

        if (!sameContract) {
          console.error(
            `MCP tool contract mismatch. Expected exactly: ${expected.join(", ")}. Received ${toolNames.length} tool name(s).`
          );
          process.exitCode = 1;
        } else {
          console.log("MCP Inspector passed: strict schema check and exactly 8 registered tools.");
        }
      }
    }
  }
}
