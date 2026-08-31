import Foundation

enum APIClientError: LocalizedError {
    case invalidResponse
    case server(String)

    var errorDescription: String? {
        switch self {
        case .invalidResponse: "Sunucudan geçersiz yanıt alındı."
        case .server(let message): message
        }
    }
}

actor APIClient {
    // Fiziksel iPhone'da localhost bilgisayarı göstermez. Burayı bilgisayarın yerel IP adresiyle değiştirin.
    static let shared = APIClient(baseURL: URL(string: "https://vitrivo-api.onrender.com")!)
    private let baseURL: URL
    private let session: URLSession

    init(baseURL: URL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    func signup(email: String, password: String) async throws -> AuthResponse {
        try await json(path: "/api/auth/signup", method: "POST", body: ["email": email, "password": password])
    }

    func login(email: String, password: String) async throws -> AuthResponse {
        try await json(path: "/api/auth/login", method: "POST", body: ["email": email, "password": password])
    }

    func credits(token: String) async throws -> CreditResponse {
        try await json(path: "/api/credits", token: token)
    }

    func upload(imageData: Data, token: String) async throws -> UploadResponse {
        let boundary = "Boundary-\(UUID().uuidString)"
        var request = URLRequest(url: baseURL.appending(path: "/api/images/upload"))
        request.httpMethod = "POST"
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var body = Data()
        body.append("--\(boundary)\r\nContent-Disposition: form-data; name=\"image\"; filename=\"urun.jpg\"\r\nContent-Type: image/jpeg\r\n\r\n".data(using: .utf8)!)
        body.append(imageData)
        body.append("\r\n--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = body
        return try await send(request)
    }

    func removeBackground(objectKey: String, token: String) async throws -> RemoveBackgroundResponse {
        try await json(path: "/api/images/remove-bg", method: "POST", token: token, body: ["object_key": objectKey])
    }

    func compose(objectKey: String, scene: ScenePreset, token: String) async throws -> ComposeResponse {
        try await json(path: "/api/images/compose", method: "POST", token: token, body: ["bg_removed_object_key": objectKey, "scene_id": scene.rawValue])
    }

    func generateCopy(productName: String, features: [String], token: String) async throws -> CopyResponse {
        struct Body: Encodable { let product_name: String; let features: [String] }
        return try await json(path: "/api/copy/generate", method: "POST", token: token, body: Body(product_name: productName, features: features))
    }

    func addDemoCredits(token: String) async throws -> CreditResponse {
        try await json(path: "/api/dev/credits", method: "POST", token: token, body: ["amount": 3])
    }

    private func json<Response: Decodable>(path: String, method: String = "GET", token: String? = nil) async throws -> Response {
        var request = URLRequest(url: baseURL.appending(path: path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        return try await send(request)
    }

    private func json<Response: Decodable, Body: Encodable>(path: String, method: String, token: String? = nil, body: Body) async throws -> Response {
        var request = URLRequest(url: baseURL.appending(path: path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let token { request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        request.httpBody = try JSONEncoder().encode(body)
        return try await send(request)
    }

    private func send<Response: Decodable>(_ request: URLRequest) async throws -> Response {
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIClientError.invalidResponse }
        guard (200..<300).contains(http.statusCode) else {
            let message = (try? JSONDecoder().decode(APIErrorBody.self, from: data).error) ?? "İşlem tamamlanamadı (\(http.statusCode))."
            throw APIClientError.server(message)
        }
        return try JSONDecoder().decode(Response.self, from: data)
    }
}
