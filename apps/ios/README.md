# iOS uygulaması

Bu klasör SwiftUI istemci kaynaklarını içerir. Windows üzerinde Xcode çalışmadığı için `.xcodeproj`, bir Mac veya bulut Mac üzerinde XcodeGen ile üretilir.

1. `brew install xcodegen`
2. Bu klasörde `xcodegen generate`
3. `AIFotografci.xcodeproj` dosyasını Xcode ile açın.
4. `project.yml` içindeki bundle ID'yi kendi benzersiz kimliğinizle değiştirin.
5. `APIClient.swift` içindeki adresi backend'in HTTPS adresiyle değiştirin.

Yerel fiziksel iPhone testi için `127.0.0.1` yerine Windows bilgisayarın aynı Wi-Fi ağındaki IP adresi gerekir. App Store sürümünde API mutlaka HTTPS olmalıdır.

