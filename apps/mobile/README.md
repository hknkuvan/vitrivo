# Expo Go önizlemesi

Bu uygulama Expo SDK 54 kullanır; mağazadaki Expo Go sürümüyle fiziksel iPhone üzerinde açılabilir.

```powershell
cd apps/mobile
Copy-Item .env.example .env
npm run start:lan
```

Terminalde görünen QR kodu iPhone'un Kamera uygulamasıyla okutun ve bağlantıyı Expo Go ile açın. Bilgisayar ve telefon aynı Wi-Fi ağında olmalıdır.

Bilgisayarın IP adresi değişirse `.env` içindeki `EXPO_PUBLIC_API_URL` değerini güncelleyin. Backend ayrıca proje kökünde `npm run dev` komutuyla açık olmalıdır.
