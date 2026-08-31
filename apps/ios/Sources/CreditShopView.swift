import StoreKit
import SwiftUI

struct CreditShopView: View {
    @StateObject private var store = CreditStore()

    var body: some View {
        NavigationStack {
            List {
                Section {
                    if store.products.isEmpty {
                        ContentUnavailableView("Paketler yükleniyor", systemImage: "creditcard", description: Text("App Store Connect ürünleri tanımlandıktan sonra burada görünür."))
                    } else {
                        ForEach(store.products, id: \.id) { product in
                            Button { Task { await store.purchase(product) } } label: {
                                HStack {
                                    VStack(alignment: .leading) {
                                        Text(product.displayName).font(.headline)
                                        Text(product.description).font(.caption).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Text(product.displayPrice).bold()
                                }
                            }.buttonStyle(.plain)
                        }
                    }
                } footer: {
                    Text("Krediler tüketilebilir dijital ürünlerdir ve süreleri dolmaz.")
                }
            }
            .navigationTitle("Kredi Paketleri")
            .task { await store.loadProducts() }
            .alert("Satın alma", isPresented: Binding(get: { store.message != nil }, set: { if !$0 { store.message = nil } })) {
                Button("Tamam", role: .cancel) {}
            } message: { Text(store.message ?? "") }
        }
    }
}
