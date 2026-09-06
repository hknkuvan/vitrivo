import { describe, expect, it } from "vitest";
import { chooseProductIdentityRoute, identityScoresPass } from "../src/services/product-identity-service.js";

describe("ürün kimliği güvenlik kuralları", () => {
  it("cam, şeffaf veya kritik yazılı ürünleri Kimliği Koru rotasına alır", () => {
    expect(chooseProductIdentityRoute("simple_accessory", true, false)).toBe("identity_preserved");
    expect(chooseProductIdentityRoute("shoe", false, true)).toBe("identity_preserved");
    expect(chooseProductIdentityRoute("other", false, false)).toBe("identity_preserved");
  });

  it("yalnızca güvenli ayakkabı, mobilya ve sade aksesuarda üretken rotaya izin verir", () => {
    expect(chooseProductIdentityRoute("shoe", false, false)).toBe("generative");
    expect(chooseProductIdentityRoute("furniture", false, false)).toBe("generative");
    expect(chooseProductIdentityRoute("simple_accessory", false, false)).toBe("generative");
  });

  it("kritik logolu üründe yüksek marka puanı olmadan sonucu geçirmez", () => {
    const scores = { overallScore: 91, shapeScore: 92, colorScore: 90, materialScore: 88, brandingScore: 89, severeMismatch: false };
    expect(identityScoresPass(scores, false)).toBe(true);
    expect(identityScoresPass(scores, true)).toBe(false);
    expect(identityScoresPass({ ...scores, brandingScore: 95 }, true)).toBe(true);
    expect(identityScoresPass({ ...scores, severeMismatch: true, brandingScore: 95 }, true)).toBe(false);
  });
});
