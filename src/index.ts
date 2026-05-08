import { McpAgent } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

/**
 * SET Financial Statement MCP Server
 *
 * ดึงข้อมูลงบการเงินจาก SETTRADE Public API
 *
 * ✅ Verified parameters (tested 2026-05):
 *   - period: YE_YYYY | Q1_YYYY | Q2_YYYY | Q3_YYYY | Q4_YYYY | 9M_YYYY
 *   - fsType: company | consolidated
 *   - accountType: income_statement | balance_sheet | cash_flow
 *   - language: en | th
 *
 * Endpoint: https://www.settrade.com/api/set/stock/{SYMBOL}/financialstatement
 */

const SETTRADE_BASE_URL = "https://www.settrade.com/api/set/stock";

type Period = "YE" | "Q1" | "Q2" | "Q3" | "Q4" | "9M";
type FsType = "company" | "consolidated";
type AccountType = "balance_sheet" | "income_statement" | "cash_flow";
type Language = "en" | "th";

interface Account {
  accountCode: string;
  accountName: string;
  amount: number | null;
  adjusted: number | null;
  level: number;
  divider: number;
  format: string;
}

interface FinancialStatementResponse {
  symbol: string;
  quarter: string;
  year: number;
  beginDate: string;
  endDate: string;
  fsType: string;
  accountFormId: string;
  downloadUrl: string;
  fsTypeDescription?: string;
  accounts: Account[];
  isRestatement: boolean;
  restatementDate?: string;
}

async function fetchFinancialStatement(
  symbol: string,
  period: Period,
  year: number,
  fsType: FsType,
  accountType: AccountType,
  language: Language = "en"
): Promise<FinancialStatementResponse> {
  const url = new URL(
    `${SETTRADE_BASE_URL}/${symbol.toUpperCase()}/financialstatement`
  );
  url.searchParams.set("accountType", accountType);
  url.searchParams.set("fsType", fsType);
  url.searchParams.set("period", `${period}_${year}`);
  url.searchParams.set("language", language);

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(
        `งบการเงิน ${period}_${year} ของ ${symbol} ยังไม่มี — บริษัทอาจยังไม่ประกาศ ` +
        `(ปกติงบไตรมาสประกาศภายใน 45 วัน, งบประจำปีภายใน 60 วัน)`
      );
    }
    throw new Error(
      `SETTRADE API error: ${response.status} ${response.statusText}`
    );
  }

  return (await response.json()) as FinancialStatementResponse;
}

/** แปลง response ให้อ่านง่าย — กรองเฉพาะรายการที่มียอด */
function formatStatement(data: FinancialStatementResponse): string {
  const period = data.quarter === "YE"
    ? `Year-End ${data.year}`
    : `${data.quarter}/${data.year}`;

  const lines = [
    `📊 ${data.symbol} — ${period}`,
    `📅 Period: ${data.beginDate.substring(0, 10)} to ${data.endDate.substring(0, 10)}`,
    `📋 Type: ${data.fsTypeDescription || data.fsType}`,
    data.isRestatement ? `⚠️  RESTATED on ${data.restatementDate}` : "",
    `🔗 Source PDF: ${data.downloadUrl}`,
    "",
    "Account Code | Account Name | Amount (Million THB)",
    "---|---|---",
  ].filter(Boolean);

  for (const acc of data.accounts) {
    if (acc.amount === null || acc.amount === undefined) continue;
    const indent = "  ".repeat(acc.level);
    const amountInMillion = acc.amount / (acc.divider || 1);
    lines.push(
      `${acc.accountCode} | ${indent}${acc.accountName} | ${amountInMillion.toLocaleString("en-US", { maximumFractionDigits: 3 })}`
    );
  }

  return lines.join("\n");
}

export class SetMCP extends McpAgent {
  server = new McpServer({
    name: "SET Financial Server",
    version: "1.0.0",
  });

  async init() {
    this.server.tool(
      "get_financial_statement",
      {
        symbol: z.string().describe("Stock symbol on SET (e.g., 'PTT', 'SCC', 'PTTEP', 'CPALL')"),
        period: z.enum(["YE", "Q1", "Q2", "Q3", "Q4", "9M"]).describe(
          "Period: YE=Year-End, Q1/Q2/Q3/Q4=Quarterly, 9M=9-Month cumulative"
        ),
        year: z.number().int().min(2000).max(2030).describe("Year (e.g., 2025, 2026)"),
        fs_type: z.enum(["company", "consolidated"]).default("consolidated")
          .describe("'company' = separate financials, 'consolidated' = group financials"),
        account_type: z.enum(["balance_sheet", "income_statement", "cash_flow"])
          .default("income_statement")
          .describe("Statement type"),
        language: z.enum(["en", "th"]).default("th").describe("Account names language"),
        format: z.enum(["json", "table"]).default("table")
          .describe("'table' = formatted markdown, 'json' = raw JSON"),
      },
      async ({ symbol, period, year, fs_type, account_type, language, format }) => {
        try {
          const data = await fetchFinancialStatement(
            symbol, period, year, fs_type, account_type, language
          );
          const text = format === "table"
            ? formatStatement(data)
            : JSON.stringify(data, null, 2);
          return { content: [{ type: "text", text }] };
        } catch (error) {
          return {
            content: [{
              type: "text",
              text: `❌ ${error instanceof Error ? error.message : String(error)}`,
            }],
            isError: true,
          };
        }
      }
    );

    this.server.tool(
      "get_full_financial_statement",
      {
        symbol: z.string(),
        period: z.enum(["YE", "Q1", "Q2", "Q3", "Q4", "9M"]),
        year: z.number().int(),
        fs_type: z.enum(["company", "consolidated"]).default("consolidated"),
        language: z.enum(["en", "th"]).default("th"),
      },
      async ({ symbol, period, year, fs_type, language }) => {
        try {
          const [bs, is_, cf] = await Promise.all([
            fetchFinancialStatement(symbol, period, year, fs_type, "balance_sheet", language),
            fetchFinancialStatement(symbol, period, year, fs_type, "income_statement", language),
            fetchFinancialStatement(symbol, period, year, fs_type, "cash_flow", language),
          ]);

          const text = [
            `# ${symbol} — ${period}/${year} (${fs_type})\n`,
            `## งบกำไรขาดทุน (Income Statement)\n${formatStatement(is_)}\n`,
            `## งบดุล (Balance Sheet)\n${formatStatement(bs)}\n`,
            `## งบกระแสเงินสด (Cash Flow)\n${formatStatement(cf)}\n`,
          ].join("\n");

          return { content: [{ type: "text", text }] };
        } catch (error) {
          return {
            content: [{
              type: "text",
              text: `❌ ${error instanceof Error ? error.message : String(error)}`,
            }],
            isError: true,
          };
        }
      }
    );

    this.server.tool(
      "compare_quarterly_trend",
      {
        symbol: z.string(),
        quarters: z.array(z.object({
          period: z.enum(["YE", "Q1", "Q2", "Q3", "Q4", "9M"]),
          year: z.number().int(),
        })).describe("e.g., [{period:'Q1',year:2026},{period:'Q1',year:2025}]"),
        fs_type: z.enum(["company", "consolidated"]).default("consolidated"),
        account_type: z.enum(["balance_sheet", "income_statement", "cash_flow"])
          .default("income_statement"),
        account_codes: z.array(z.string()).optional()
          .describe("Filter to specific account codes (e.g., ['409996','419999'])"),
      },
      async ({ symbol, quarters, fs_type, account_type, account_codes }) => {
        try {
          const fetched = await Promise.all(
            quarters.map(async (q) => {
              try {
                return {
                  label: `${q.period}_${q.year}`,
                  data: await fetchFinancialStatement(
                    symbol, q.period, q.year, fs_type, account_type, "th"
                  ),
                };
              } catch (e) {
                return {
                  label: `${q.period}_${q.year}`,
                  error: e instanceof Error ? e.message : String(e),
                };
              }
            })
          );

          const successful = fetched.filter((f) => "data" in f) as Array<{ label: string; data: FinancialStatementResponse }>;
          if (successful.length === 0) {
            return {
              content: [{ type: "text", text: "❌ No data fetched successfully" }],
              isError: true,
            };
          }

          const allCodes = new Set<string>();
          if (account_codes && account_codes.length > 0) {
            account_codes.forEach((c) => allCodes.add(c));
          } else {
            successful.forEach((s) =>
              s.data.accounts.forEach((a) => {
                if (a.amount !== null) allCodes.add(a.accountCode);
              })
            );
          }

          const headers = ["Code", "Account", ...successful.map((s) => s.label)];
          const rows: string[][] = [headers, headers.map(() => "---")];

          for (const code of allCodes) {
            const firstFound = successful
              .map((s) => s.data.accounts.find((a) => a.accountCode === code))
              .find((a) => a !== undefined);
            if (!firstFound) continue;
            const row = [code, firstFound.accountName];
            for (const s of successful) {
              const acc = s.data.accounts.find((a) => a.accountCode === code);
              if (acc?.amount === null || acc?.amount === undefined) {
                row.push("-");
              } else {
                row.push((acc.amount / (acc.divider || 1)).toLocaleString("en-US", { maximumFractionDigits: 3 }));
              }
            }
            rows.push(row);
          }

          const table = rows.map((r) => `| ${r.join(" | ")} |`).join("\n");
          const errors = fetched.filter((f) => "error" in f);
          const errorSection = errors.length > 0
            ? `\n\n⚠️  Errors:\n${errors.map((e: any) => `- ${e.label}: ${e.error}`).join("\n")}`
            : "";

          return {
            content: [{
              type: "text",
              text: `# ${symbol} — Quarterly Comparison (${account_type}, ${fs_type})\nUnit: Million THB\n\n${table}${errorSection}`,
            }],
          };
        } catch (error) {
          return {
            content: [{
              type: "text",
              text: `❌ ${error instanceof Error ? error.message : String(error)}`,
            }],
            isError: true,
          };
        }
      }
    );

    this.server.tool(
      "list_available_periods",
      {
        symbol: z.string(),
        fs_type: z.enum(["company", "consolidated"]).default("consolidated"),
        from_year: z.number().int().default(2024),
        to_year: z.number().int().default(2026),
      },
      async ({ symbol, fs_type, from_year, to_year }) => {
        const periods: Array<{ period: Period; year: number }> = [];
        for (let y = from_year; y <= to_year; y++) {
          for (const p of ["Q1", "Q2", "Q3", "Q4", "9M", "YE"] as Period[]) {
            periods.push({ period: p, year: y });
          }
        }

        const results = await Promise.all(
          periods.map(async ({ period, year }) => {
            try {
              const url = new URL(
                `${SETTRADE_BASE_URL}/${symbol.toUpperCase()}/financialstatement`
              );
              url.searchParams.set("accountType", "income_statement");
              url.searchParams.set("fsType", fs_type);
              url.searchParams.set("period", `${period}_${year}`);
              url.searchParams.set("language", "en");
              const r = await fetch(url.toString());
              return { period: `${period}_${year}`, available: r.ok };
            } catch {
              return { period: `${period}_${year}`, available: false };
            }
          })
        );

        const available = results.filter((r) => r.available).map((r) => r.period);
        return {
          content: [{
            type: "text",
            text: `📅 ${symbol} — Available periods (${fs_type}):\n${available.join(", ") || "(none)"}`,
          }],
        };
      }
    );
  }
}

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response(
        JSON.stringify({
          status: "ok",
          service: "SET Financial MCP Server",
          version: "1.0.0",
          tools: [
            "get_financial_statement",
            "get_full_financial_statement",
            "compare_quarterly_trend",
            "list_available_periods",
          ],
          endpoints: ["/sse", "/mcp"],
        }, null, 2),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.pathname === "/sse" || url.pathname === "/sse/message") {
      return SetMCP.serveSSE("/sse").fetch(request, env, ctx);
    }

    if (url.pathname === "/mcp") {
      return SetMCP.serve("/mcp").fetch(request, env, ctx);
    }

    return new Response("Not found", { status: 404 });
  },
};

interface Env {
  MCP_OBJECT: DurableObjectNamespace;
}
