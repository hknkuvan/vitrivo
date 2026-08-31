import Foundation

enum ScenePreset: String, CaseIterable, Identifiable, Codable {
    case whiteStudio = "white_studio"
    case woodTable = "wood_table"
    case lifestyleIndoor = "lifestyle_indoor"
    case outdoor

    var id: String { rawValue }

    var title: String {
        switch self {
        case .whiteStudio: "Beyaz Stüdyo"
        case .woodTable: "Ahşap Masa"
        case .lifestyleIndoor: "Ev Yaşamı"
        case .outdoor: "Açık Hava"
        }
    }

    var symbol: String {
        switch self {
        case .whiteStudio: "square.fill"
        case .woodTable: "table.furniture.fill"
        case .lifestyleIndoor: "sofa.fill"
        case .outdoor: "leaf.fill"
        }
    }
}

struct AuthResponse: Decodable {
    let accessToken: String

    enum CodingKeys: String, CodingKey { case accessToken = "access_token" }
}

struct CreditResponse: Decodable { let balance: Int }

struct UploadResponse: Decodable {
    let objectKey: String
    enum CodingKeys: String, CodingKey { case objectKey = "object_key" }
}

struct RemoveBackgroundResponse: Decodable {
    let backgroundObjectKey: String
    let demoMode: Bool
    enum CodingKeys: String, CodingKey {
        case backgroundObjectKey = "bg_removed_object_key"
        case demoMode = "demo_mode"
    }
}

struct ComposeResponse: Decodable {
    let finalURL: URL
    let balance: Int
    enum CodingKeys: String, CodingKey { case finalURL = "final_url"; case balance }
}

struct CopyResponse: Decodable { let text: String }

struct APIErrorBody: Decodable { let error: String }

