import test from "node:test";
import assert from "node:assert/strict";
import { gardenTime, gardenHour, gardenWeather, gardenAnimals } from "../src/lib/farm-scene.ts";

test("garden follows the hour of day", () => {
  assert.equal(gardenTime(6), "dawn");
  assert.equal(gardenTime(12), "day");
  assert.equal(gardenTime(18), "dusk");
  assert.equal(gardenTime(23), "night");
  assert.equal(gardenTime(2), "night");
});

test("garden time uses the saved weather area's timezone", () => {
  const now = new Date("2026-11-11T12:00:00Z");
  assert.equal(gardenHour(now, "Africa/Mbabane"), 14);
  assert.equal(gardenHour(now, "Pacific/Auckland"), 1);
});

test("rain, showers, thunderstorms and fog produce distinct garden scenes", () => {
  assert.equal(gardenWeather(61, 0), "rain");
  assert.equal(gardenWeather(80, 0), "rain");
  assert.equal(gardenWeather(95, 0), "storm");
  assert.equal(gardenWeather(45, 0), "fog");
  assert.equal(gardenWeather(0, 0), "clear");
  assert.equal(gardenWeather(3, 0), "cloudy");
  assert.equal(gardenWeather(null, null), "unknown");
});

test("every scene has animals and never worms", () => {
  for (const time of ["dawn", "day", "dusk", "night"]) {
    for (const weather of ["clear", "cloudy", "rain", "storm", "snow", "fog", "unknown"]) {
      const animals = gardenAnimals(time, weather);
      assert.ok(animals.length >= 1);
      assert.ok(animals.every(a => !/worm/i.test(a.name)));
    }
  }
});
