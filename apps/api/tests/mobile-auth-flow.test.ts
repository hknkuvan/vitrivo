import { describe, expect, it } from "vitest";
import { accountDisplayName, canCompareBeforeAfter, clampSliderHandle, isPrivateRelayEmail, isSuccessfulDownload, resolveSignupOutcome } from "../../mobile/authFlow.js";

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

describe("tam çözünürlüklü indirme — signed URL retry kararı", () => {
  it("2xx yanıtı başarılı sayar (dosya byte'ları olduğu gibi kaydedilir)", () => {
    expect(isSuccessfulDownload(200)).toBe(true);
    expect(isSuccessfulDownload(206)).toBe(true);
  });

  it("403/401 (süresi dolmuş signed URL) ve diğer hataları başarısız sayar → taze URL alınıp tekrar denenir", () => {
    expect(isSuccessfulDownload(403)).toBe(false);
    expect(isSuccessfulDownload(401)).toBe(false);
    expect(isSuccessfulDownload(500)).toBe(false);
    expect(isSuccessfulDownload(0)).toBe(false);
    expect(isSuccessfulDownload(Number.NaN)).toBe(false);
  });
});

describe("Apple gizli e-posta gösterimi", () => {
  it("privaterelay adresini gizli sayar (büyük/küçük harf ve boşluk farketmez)", () => {
    expect(isPrivateRelayEmail("n56rv2p9xk@privaterelay.appleid.com")).toBe(true);
    expect(isPrivateRelayEmail("  HAKAN@PRIVATERELAY.APPLEID.COM  ")).toBe(true);
  });

  it("normal e-postayı ve boş değeri gizli saymaz", () => {
    expect(isPrivateRelayEmail("butik.moda@gmail.com")).toBe(false);
    expect(isPrivateRelayEmail(undefined)).toBe(false);
    expect(isPrivateRelayEmail("")).toBe(false);
  });

  it("gizli adreste yerel kısmı isim olarak göstermez, yedeği kullanır", () => {
    expect(accountDisplayName("n56rv2p9xk@privaterelay.appleid.com", "Vitrivo Üyesi")).toBe("Vitrivo Üyesi");
  });

  it("normal e-postada @ öncesini görünen ad yapar", () => {
    expect(accountDisplayName("butik.moda@gmail.com", "Vitrivo Üyesi")).toBe("butik.moda");
  });

  it("e-posta yoksa yedek adı döndürür", () => {
    expect(accountDisplayName("", "Vitrivo Üyesi")).toBe("Vitrivo Üyesi");
    expect(accountDisplayName(undefined, "Vitrivo Üyesi")).toBe("Vitrivo Üyesi");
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
