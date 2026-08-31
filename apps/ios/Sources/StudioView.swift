import PhotosUI
import SwiftUI
import UIKit

struct StudioView: View {
    @EnvironmentObject private var model: AppModel
    @State private var pickerItem: PhotosPickerItem?
    @State private var productName = ""
    @State private var features = ""
    @State private var showsCreditShop = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    hero
                    imagePicker
                    scenePicker
                    Button("Görseli hazırla · 1 kredi") { Task { await model.processImage() } }
                        .buttonStyle(.borderedProminent).controlSize(.large).frame(maxWidth: .infinity)
                        .disabled(model.selectedImageData == nil || model.credits < 1 || model.isWorking)
                    if model.credits < 1 { noCredits }
                    result
                    copyEditor
                }
                .padding()
            }
            .navigationTitle("Stüdyo")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button("Kredi paketleri", systemImage: "creditcard") { showsCreditShop = true }
                        Button("Çıkış yap", role: .destructive) { model.logout() }
                    } label: {
                        Label("\(model.credits) kredi", systemImage: "sparkles")
                    }
                }
            }
            .sheet(isPresented: $showsCreditShop) { CreditShopView() }
            .overlay { if model.isWorking { ZStack { Color.black.opacity(0.12).ignoresSafeArea(); ProgressView("Hazırlanıyor…").padding().background(.regularMaterial, in: .rect(cornerRadius: 16)) } } }
        }
    }

    private var hero: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Ürünün sahneye çıksın").font(.title2.bold())
            Text("Net ve iyi ışık alan bir ürün fotoğrafı seç. En iyi sonucu sade arka planla alırsın.").foregroundStyle(.secondary)
        }
    }

    private var imagePicker: some View {
        PhotosPicker(selection: $pickerItem, matching: .images) {
            Group {
                if let data = model.selectedImageData, let image = UIImage(data: data) {
                    Image(uiImage: image).resizable().scaledToFit().frame(maxHeight: 330)
                } else {
                    ContentUnavailableView("Ürün fotoğrafı seç", systemImage: "photo.badge.plus", description: Text("JPEG veya PNG · En fazla 12 MB"))
                }
            }
            .frame(maxWidth: .infinity, minHeight: 220).background(Color.secondary.opacity(0.08), in: .rect(cornerRadius: 20))
        }
        .onChange(of: pickerItem) { _, item in
            Task { model.selectedImageData = try? await item?.loadTransferable(type: Data.self) }
        }
    }

    private var scenePicker: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Sahne seç").font(.headline)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack {
                    ForEach(ScenePreset.allCases) { scene in
                        Button { model.selectedScene = scene } label: {
                            VStack(spacing: 10) {
                                Image(systemName: scene.symbol).font(.title2)
                                Text(scene.title).font(.caption.bold())
                            }
                            .frame(width: 105, height: 90)
                            .background(model.selectedScene == scene ? Color.accentColor.opacity(0.16) : Color.secondary.opacity(0.08), in: .rect(cornerRadius: 16))
                            .overlay(RoundedRectangle(cornerRadius: 16).stroke(model.selectedScene == scene ? Color.accentColor : .clear, lineWidth: 2))
                        }.buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private var noCredits: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("İşlem için kredi gerekiyor", systemImage: "creditcard")
                .font(.headline)
            Text("App Store ürünleri bağlanana kadar geliştirme sunucusundan 3 test kredisi ekleyebilirsin.").font(.subheadline).foregroundStyle(.secondary)
            Button("3 test kredisi ekle") { Task { await model.addDemoCredits() } }.buttonStyle(.bordered)
        }.padding().background(Color.orange.opacity(0.12), in: .rect(cornerRadius: 16))
    }

    @ViewBuilder private var result: some View {
        if let url = model.resultURL {
            VStack(alignment: .leading, spacing: 12) {
                Text("Hazır görsel").font(.headline)
                AsyncImage(url: url) { phase in
                    if let image = phase.image { image.resizable().scaledToFit() }
                    else if phase.error != nil { ContentUnavailableView("Görsel yüklenemedi", systemImage: "exclamationmark.triangle") }
                    else { ProgressView().frame(maxWidth: .infinity, minHeight: 220) }
                }.clipShape(.rect(cornerRadius: 20))
                if model.demoMode { Label("Demo modu: gerçek arka plan silme anahtarı henüz eklenmedi.", systemImage: "info.circle").font(.caption).foregroundStyle(.secondary) }
                ShareLink(item: url) { Label("Paylaş", systemImage: "square.and.arrow.up") }.buttonStyle(.bordered)
            }
        }
    }

    private var copyEditor: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("İlan açıklaması").font(.headline)
            TextField("Ürün adı", text: $productName).textFieldStyle(.roundedBorder)
            TextField("Özellikler (virgülle ayır)", text: $features, axis: .vertical).textFieldStyle(.roundedBorder)
            Button("Türkçe açıklama üret") { Task { await model.generateCopy(productName: productName, rawFeatures: features) } }
                .buttonStyle(.bordered).disabled(productName.isEmpty || model.isWorking)
            if !model.generatedCopy.isEmpty {
                Text(model.generatedCopy).textSelection(.enabled).padding().background(Color.secondary.opacity(0.08), in: .rect(cornerRadius: 16))
            }
        }
    }
}
