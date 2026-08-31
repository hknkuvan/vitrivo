import SwiftUI

struct AuthView: View {
    @EnvironmentObject private var model: AppModel
    @State private var email = ""
    @State private var password = ""
    @State private var isSignup = true

    var body: some View {
        NavigationStack {
            VStack(spacing: 22) {
                Spacer()
                Image(systemName: "camera.aperture")
                    .font(.system(size: 64, weight: .semibold))
                    .foregroundStyle(.tint)
                VStack(spacing: 8) {
                    Text("AI Ürün Fotoğrafçısı").font(.largeTitle.bold()).multilineTextAlignment(.center)
                    Text("Ürününü yükle, satışa hazır görsel ve açıklaman dakikalar içinde hazır olsun.")
                        .foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
                VStack(spacing: 14) {
                    TextField("E-posta", text: $email).textInputAutocapitalization(.never).keyboardType(.emailAddress).textContentType(.emailAddress)
                    SecureField("Şifre (en az 8 karakter)", text: $password).textContentType(isSignup ? .newPassword : .password)
                }
                .textFieldStyle(.roundedBorder)
                Button(isSignup ? "Ücretsiz hesap oluştur" : "Giriş yap") {
                    Task { await model.authenticate(email: email, password: password, signup: isSignup) }
                }
                .buttonStyle(.borderedProminent).controlSize(.large).frame(maxWidth: .infinity)
                .disabled(email.isEmpty || password.count < 8 || model.isWorking)
                Button(isSignup ? "Zaten hesabın var mı? Giriş yap" : "Yeni misin? Hesap oluştur") { isSignup.toggle() }
                    .font(.subheadline)
                Spacer()
            }
            .padding(28)
            .overlay { if model.isWorking { ProgressView().controlSize(.large) } }
        }
    }
}

