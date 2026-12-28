import test from "node:test";
import assert from "node:assert/strict";
import { formatDiscordEmbed, formatTelegramText, pollDealsOnce } from "./bot.mjs";

test("formats Discord & Telegram deal messages cleanly for US & UK", () => {
  const deal = { asin: "B01MTB55WH", title: "Anker Soundcore 2", current_cents: 2499, reference_cents: 3999, discount_pct: 37.5 };
  const embed = formatDiscordEmbed(deal, "uk");
  assert.equal(embed.url, "https://www.amazon.co.uk/dp/B01MTB55WH");
  assert.equal(embed.fields[0].value, "£24.99");
  assert.match(formatTelegramText(deal, "uk"), /38% below 45-day normal/);
});

test("pollDealsOnce fetches deals, deduplicates repeats, and posts to Discord", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, method: init?.method ?? "GET" });
    if (url.includes("/api/v1/deals")) {
      return new Response(JSON.stringify({
        deals: [{ asin: "B01NBKTPTS", title: "Instant Pot", current_cents: 6999, reference_cents: 9999, discount_pct: 30 }],
      }), { status: 200 });
    }
    return new Response(null, { status: 204 });
  };
  const seen = new Set();
  const r1 = await pollDealsOnce({ apiKey: "pk_test", discordWebhookUrl: "https://discord.example/hook" }, { fetchImpl: mockFetch, seen });
  const r2 = await pollDealsOnce({ apiKey: "pk_test", discordWebhookUrl: "https://discord.example/hook" }, { fetchImpl: mockFetch, seen });
  assert.equal(r1.posted, 1);
  assert.equal(r2.posted, 0, "deduped second poll");
});
