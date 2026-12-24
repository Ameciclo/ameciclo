import { describe, expect, it } from "vitest";
import { sinistroSeverity } from "./sinistros";

describe("sinistroSeverity", () => {
  it("classifica pelas faixas de chamados do SAMU", () => {
    expect(sinistroSeverity(150)).toBe("high");
    expect(sinistroSeverity(1886)).toBe("high");
    expect(sinistroSeverity(149)).toBe("medium");
    expect(sinistroSeverity(50)).toBe("medium");
    expect(sinistroSeverity(49)).toBe("low");
    expect(sinistroSeverity(0)).toBe("low");
  });
});
