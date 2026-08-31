import Foundation

@MainActor
final class AppModel: ObservableObject {
    @Published var token: String?
    @Published var credits = 0
    @Published var selectedImageData: Data?
    @Published var selectedScene: ScenePreset = .whiteStudio
    @Published var resultURL: URL?
    @Published var generatedCopy = ""
    @Published var isWorking = false
    @Published var errorMessage: String?
    @Published var demoMode = false

    private let api = APIClient.shared
    private let tokenStore = TokenStore()

    func restoreSession() async {
        token = tokenStore.read()
        if token != nil { await refreshCredits() }
    }

    func authenticate(email: String, password: String, signup: Bool) async {
        await perform {
            let response = signup
                ? try await self.api.signup(email: email, password: password)
                : try await self.api.login(email: email, password: password)
            self.token = response.accessToken
            self.tokenStore.save(response.accessToken)
            await self.refreshCredits()
        }
    }

    func processImage() async {
        guard let token, let selectedImageData else { return }
        await perform {
            let upload = try await self.api.upload(imageData: selectedImageData, token: token)
            let removed = try await self.api.removeBackground(objectKey: upload.objectKey, token: token)
            self.demoMode = removed.demoMode
            let composed = try await self.api.compose(objectKey: removed.backgroundObjectKey, scene: self.selectedScene, token: token)
            self.resultURL = composed.finalURL
            self.credits = composed.balance
        }
    }

    func generateCopy(productName: String, rawFeatures: String) async {
        guard let token, !productName.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        let features = rawFeatures.split(separator: ",").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        await perform {
            self.generatedCopy = try await self.api.generateCopy(productName: productName, features: features, token: token).text
        }
    }

    func addDemoCredits() async {
        guard let token else { return }
        await perform { self.credits = try await self.api.addDemoCredits(token: token).balance }
    }

    func logout() {
        token = nil
        credits = 0
        tokenStore.delete()
    }

    private func refreshCredits() async {
        guard let token else { return }
        do { credits = try await api.credits(token: token).balance } catch { errorMessage = error.localizedDescription }
    }

    private func perform(_ operation: @escaping () async throws -> Void) async {
        isWorking = true
        errorMessage = nil
        defer { isWorking = false }
        do { try await operation() } catch { errorMessage = error.localizedDescription }
    }
}
