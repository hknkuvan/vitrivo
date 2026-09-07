import { describe, expect, it } from "vitest";
import { canCompareBeforeAfter, clampSliderHandle, resolveSignupOutcome } from "../../mobile/authFlow.js";

describe("mobil signup response sözleşmesi", () => {
  it("doğrulama kapalıyken access_token ile doğrudan oturum açar", () => {
    const outcome = resolveSignupOutcome({
      access_token: "tok_123",
      requires_email_verification: false,
      verification_token: "verif_should_be_ignored",
      user: { email: "Butik@Example.com" }
    });
    expect(outcome).toEqual({ kind: "session", accessToken: "tok_123", email: "Butik@Example.com" });
  });

  it("doğrulama açıkken kullanıcıyı verify ekranına yönlendirir", () => {
    const outcome = resolveSignupOutcome({ requires_email_verification: true, verification_token: "verif_1" });
    expect(outcome).toEqual({ kind: "verify", verificationToken: "verif_1" });
  });

  it("access_token yoksa verify ekranına düşer", () => {
    const outcome = resolveSignupOutcome({ requires_email_verification: false });
    expect(outcome).toEqual({ kind: "verify", verificationToken: undefined });
  });
});

describe("önce/sonra karşılaştırması uygunluğu", () => {
  it("gerçek kaynak fotoğraf ve farklı sonuç varken açılır", () => {
    expect(canCompareBeforeAfter("file://source.jpg", "https://cdn/result.jpg")).toBe(true);
  });

  it("kaynak fotoğraf yoksa (galeri kaydı) kapalıdır", () => {
    expect(canCompareBeforeAfter(undefined, "https://cdn/result.jpg")).toBe(false);
  });

  it("kaynak ile sonuç aynıysa sahte karşılaştırma göstermez", () => {
    expect(canCompareBeforeAfter("https://cdn/x.jpg", "https://cdn/x.jpg")).toBe(false);
  });
});

describe("slider tutacağı sınırlama", () => {
  it("0 ile genişlik arasına sıkıştırır", () => {
    expect(clampSliderHandle(-40, 300)).toBe(0);
    expect(clampSliderHandle(999, 300)).toBe(300);
    expect(clampSliderHandle(150, 300)).toBe(150);
  });

  it("ölçüm yokken veya geçersiz girişte 0 döner", () => {
    expect(clampSliderHandle(150, 0)).toBe(0);
    expect(clampSliderHandle(Number.NaN, 300)).toBe(0);
  });
});
