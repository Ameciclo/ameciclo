import { describe, expect, it } from "vitest";
import { countMarkerSize } from "./CountMarkers";

describe("countMarkerSize", () => {
  it("cresce com o total e fica entre 18 e 44 px", () => {
    expect(countMarkerSize(0)).toBe(18);
    const small = countMarkerSize(96);
    const medium = countMarkerSize(412);
    const large = countMarkerSize(1284);
    const huge = countMarkerSize(8910);
    expect(small).toBeGreaterThanOrEqual(18);
    expect(medium).toBeGreaterThan(small);
    expect(large).toBeGreaterThan(medium);
    expect(huge).toBe(44);
    expect(countMarkerSize(100000)).toBe(44);
  });
});
