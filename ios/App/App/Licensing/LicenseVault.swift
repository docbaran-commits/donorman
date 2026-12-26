import Foundation
import Security

/// What this phone remembers about earlier checks. It fills the gaps when Apple's list is
/// not there, and it notices a clock that went backwards. It never overrules Apple.
struct LicenseRecord: Codable, Equatable {
    /// A permanent purchase was verified, and not taken back since.
    var lifetime = false
    var trialStartedAt: Date?
    /// When Apple's list last confirmed the permanent purchase.
    var verifiedAt: Date?
    /// The latest moment this phone is known to have reached.
    var latestSeen: Date?
    var reminderDismissed = false
}

/// Keeps the record in the Keychain of this device, where it outlives the app itself.
struct LicenseVault {
    let service: String

    private var query: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: "license",
        ]
    }

    func load() -> LicenseRecord {
        var search = query
        search[kSecReturnData as String] = true
        search[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(search as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data,
              let record = try? JSONDecoder().decode(LicenseRecord.self, from: data)
        else { return LicenseRecord() }
        return record
    }

    func save(_ record: LicenseRecord) {
        guard let data = try? JSONEncoder().encode(record) else { return }
        let change = [kSecValueData as String: data]
        let status = SecItemUpdate(query as CFDictionary, change as CFDictionary)
        guard status == errSecItemNotFound else { return }
        var item = query
        item[kSecValueData as String] = data
        // Never in a backup, and never on another device.
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(item as CFDictionary, nil)
    }

    func clear() {
        SecItemDelete(query as CFDictionary)
    }
}
