import test from "node:test";
import assert from "node:assert/strict";
import { fetchWeatherReport, describeWeather, weatherRisks, groupRainEvents } from "../src/lib/weather.ts";

test("every completed day can be represented, even when there was no precipitation", async () => {
  const original = globalThis.fetch;
  const requested = [];
  globalThis.fetch = async (url) => {
    requested.push(String(url));
    return new Response(JSON.stringify({
      utc_offset_seconds: 7200,
      hourly: {time: ["2026-11-01T12:00", "2026-11-01T13:00"], precipitation: [0, 1.2]},
      daily: {
        time: ["2026-11-01", "2026-11-02"],
        precipitation_sum: [0, 5.6],
        temperature_2m_max: [28, 35],
        temperature_2m_min: [17, 20],
        wind_gusts_10m_max: [12, 28],
        weather_code: [0, 61],
      },
    }), { status: 200 });
  };
  try {
    const report = await fetchWeatherReport(-26.45, 31.95);
    assert.equal(report.days.length, 2);
    assert.equal(report.rainEvents.length, 1);
    assert.equal(report.days[0].rainMm, 0);
    assert.equal(report.days[1].rainMm, 5.6);
    assert.equal(report.days[0].minTempC, 17);
    assert.equal(describeWeather(report.days[0].weatherCode), "Clear sky");
    assert.equal(describeWeather(report.days[1].weatherCode), "Rain or showers");
    assert.match(requested[0], /past_days=30/);
    assert.match(requested[0], /timezone=auto/);
  } finally {
    globalThis.fetch = original;
  }
});

test("weather conditions yield gardening advisories only past their thresholds", () => {
  assert.deepEqual(weatherRisks({
    date: "2026-11-02", rainMm: 0, maxTempC: 27, minTempC: 15,
    weatherCode: 1, maxWindGustKmh: 12,
  }), []);
  const warnings = weatherRisks({
    date: "2026-11-03", rainMm: 45, maxTempC: 37, minTempC: 20,
    weatherCode: 95, maxWindGustKmh: 75,
  });
  assert.equal(warnings.length, 4);
});

test("invalid geographic coordinates are rejected before any network request", async () => {
  await assert.rejects(() => fetchWeatherReport(NaN, 24), /Invalid weather coordinates/);
  await assert.rejects(() => fetchWeatherReport(-100, 24), /Invalid weather coordinates/);
});

test("separate showers on one day create separate rain episodes", () => {
  const hourly = {
    time: ["2026-11-17T07:00", "2026-11-17T08:00", "2026-11-17T09:00",
      "2026-11-17T10:00", "2026-11-17T11:00", "2026-11-17T12:00",
      "2026-11-18T07:00"],
    precipitation: [0.3, 0.6, 0, 0.1, 1.4, 0, 4],
  };
  const events = groupRainEvents(hourly, 7200, "2026-11-18");
  assert.equal(events.length, 2);
  assert.deepEqual(events.map(event => event.hours), [2, 2]);
  assert.deepEqual(events.map(event => event.rainMm), [0.9, 1.5]);
  assert.equal(events[0].startAt, "2026-11-17T05:00:00.000Z");
  assert.equal(events[1].startAt, "2026-11-17T08:00:00.000Z");
  assert.equal(events[0].localDate, "2026-11-17");
});

test("zero rainfall, invalid values and future hours cannot create rain events", () => {
  assert.deepEqual(groupRainEvents({
    time: ["2026-11-17T08:00", "2026-11-17T09:00", "2026-11-18T01:00"],
    precipitation: [0, null, 5],
  }, 7200, "2026-11-18"), []);
});
