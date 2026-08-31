import StoreKit

@MainActor
final class CreditStore: ObservableObject {
    private let serverVerificationEnabled = false
    static let productIDs = [
        "com.example.aifotografci.credit.10",
        "com.example.aifotografci.credit.50",
        "com.example.aifotografci.credit.200"
    ]

    @Published private(set) var products: [Product] = []
    @Published var message: String?

    func loadProducts() async {
        do {
            products = try await Product.products(for: Self.productIDs).sorted { $0.price < $1.price }
        } catch {
            message = "Kredi paketleri yüklenemedi: \(error.localizedDescription)"
        }
    }

    func purchase(_ product: Product) async {
        guard serverVerificationEnabled else {
            message = "Ödeme güvenli sunucu doğrulaması tamamlandıktan sonra açılacak. Şu anda ücret alınmadı."
            return
        }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let transaction):
                    // Backend doğrulaması tamamlandığında imzalı işlem burada sunucuya gönderilecek.
                    // Kredi yüklenmeden işlemi bitirmeyerek tüketilmiş görünmesini engelliyoruz.
                    message = "Satın alma alındı. Sunucu doğrulaması henüz yapılandırılmadı (\(transaction.productID))."
                case .unverified:
                    message = "Satın alma Apple tarafından doğrulanamadı."
                }
            case .pending: message = "Satın alma onay bekliyor."
            case .userCancelled: break
            @unknown default: message = "Bilinmeyen satın alma sonucu."
            }
        } catch {
            message = error.localizedDescription
        }
    }
}
