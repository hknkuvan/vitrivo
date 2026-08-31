import SwiftUI

struct RootView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        Group {
            if model.token == nil { AuthView() }
            else { StudioView() }
        }
        .tint(Color(red: 0.45, green: 0.25, blue: 0.95))
        .alert("Bir sorun oluştu", isPresented: Binding(get: { model.errorMessage != nil }, set: { if !$0 { model.errorMessage = nil } })) {
            Button("Tamam", role: .cancel) {}
        } message: {
            Text(model.errorMessage ?? "")
        }
    }
}

