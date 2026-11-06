import test from "node:test";
import assert from "node:assert/strict";
import { parseCurrentWeather, fetchCurrentWeather } from "../src/lib/current-weather.ts";

const example = {
  timezone_abbreviation: "SAST",
  utc_offset_seconds: 7200,
  current: {
    time: "2026-11-05T12:15",
    interval: 900,
    temperature_2m: 30.4,
    apparent_temperature: 32.8,
    relative_humidity_2m: 61,
    rain: 0.2,
    weather_code: 2,
    wind_speed_10m: 15.4,
    is_day: 1,
  },
};

test("current weather includes model timestamp, rain interval, humidity, wind and feels-like", () => {
  const now = parseCurrentWeather(example);
  assert.equal(now.observedAt, "2026-11-05T12:15");
  assert.equal(now.observedAtUtc, "2026-11-05T10:15:00.000Z");
  assert.equal(now.temperatureC, 30.4);
  assert.equal(now.feelsLikeC, 32.8);
  assert.equal(now.humidityPercent, 61);
  assert.equal(now.recentRainMm, 0.2);
  assert.equal(now.intervalMinutes, 15);
  assert.equal(now.windKmh, 15.4);
  assert.equal(now.weatherCode, 2);
  assert.equal(now.isDay, true);
  assert.equal(now.timezoneAbbreviation, "SAST");
});

test("missing optional variables never become fake zero values", () => {
  const result = parseCurrentWeather({ current: {
    time: "2026-11-05T12:15", temperature_2m: 29.1, rain: null,
  } });
  assert.equal(result.recentRainMm, null);
  assert.equal(result.humidityPercent, null);
  assert.equal(result.feelsLikeC, null);
  assert.equal(result.intervalMinutes, null);
  assert.equal(result.isDay, null);
  assert.equal(result.observedAtUtc, null);
});

test("incomplete weather responses fail rather than invent conditions", () => {
  assert.throws(() => parseCurrentWeather({}), /unavailable/);
  assert.throws(() => parseCurrentWeather({ current: {
    time: "2026-11-05T12:15", temperature_2m: null,
  } }), /Incomplete/);
});

test("requests one location with an explicit 15 minute cache", async () => {
  const original = globalThis.fetch;
  const urls = [];
  const options = [];
  globalThis.fetch = async (url, config) => {
    urls.push(String(url));
    options.push(config);
    return new Response(JSON.stringify(example), { status: 200 });
  };
  try {
    const result = await fetchCurrentWeather(-26.45, 31.95);
    assert.equal(result.temperatureC, 30.4);
    assert.match(urls[0], /current=temperature_2m/);
    assert.match(urls[0], /timezone=auto/);
    assert.equal(options[0].next.revalidate, 900);
  } finally {
    globalThis.fetch = original;
  }
});

test("invalid coordinates are rejected before contacting weather service", async () => {
  await assert.rejects(() => fetchCurrentWeather(-100, 31), /Invalid weather coordinates/);
  await assert.rejects(() => fetchCurrentWeather(26, Infinity), /Invalid weather coordinates/);
});
