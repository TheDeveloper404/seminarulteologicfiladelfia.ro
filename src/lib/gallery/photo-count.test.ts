import { describe, expect, it } from "vitest";
import { formatPhotoCount } from "./photo-count";

describe("formatPhotoCount", () => {
  it.each([
    [0, "0 poze"],
    [1, "1 poză"],
    [2, "2 poze"],
    [19, "19 poze"],
    [20, "20 de poze"],
    [25, "25 de poze"],
    [100, "100 de poze"],
    [101, "101 poze"],
    [119, "119 poze"],
    [120, "120 de poze"],
  ])("%i → %s", (count, expected) => {
    expect(formatPhotoCount(count)).toBe(expected);
  });
});
