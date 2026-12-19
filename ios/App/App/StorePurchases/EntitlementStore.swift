import Foundation
import Security
import StoreKit

struct PurchaseProductInfo {
    let id: String
    let displayName: String
    let description: String
    let displayPrice: String
    let price: Double
}

struct EntitlementSnapshot {
    var status: String
    var hasAccess: Bool
    var trialStartedAt: String?
    var trialExpiresAt: String?
    var daysRemaining: Int?
    var unlockOwned: Bool
    var trialOwned: Bool
    var source: String
    var message: String?

    func asDictionary() -> [String: Any] {
        var payload: [String: Any] = [
            "status": status,
            "hasAccess": hasAccess,
            "unlockOwned": unlockOwned,
            "trialOwned": trialOwned,
            "source": source,
            "trialStartedAt": trialStartedAt ?? NSNull(),
            "trialExpiresAt": trialExpiresAt ?? NSNull(),
            "daysRemaining": daysRemaining ?? NSNull(),
            "message": message ?? NSNull(),
        ]
        return payload
    }

    static func fromDictionary(_ payload: [String: Any], source: String) -> EntitlementSnapshot {
        EntitlementSnapshot(
            status: payload["status"] as? String ?? "unknown",
            hasAccess: payload["hasAccess"] as? Bool ?? false,
            trialStartedAt: payload["trialStartedAt"] as? String,
            trialExpiresAt: payload["trialExpiresAt"] as? String,
            daysRemaining: payload["daysRemaining"] as? Int,
            unlockOwned: payload["unlockOwned"] as? Bool ?? false,
            trialOwned: payload["trialOwned"] as? Bool ?? false,
            source: source,
            message: payload["message"] as? String
        )
    }
}

enum PurchaseConfig {
    static var trialProductId = "com.docbaran.donorman.trial30"
    static var unlockProductId = "com.docbaran.donorman.unlock"
    static var trialDurationDays = 30

    static var trialDuration: TimeInterval {
        #if DEBUG
        if let raw = ProcessInfo.processInfo.environment["DONORMAN_TRIAL_DURATION_SECONDS"],
           let seconds = TimeInterval(raw), seconds > 0 {
            return seconds
        }
        #endif
        return TimeInterval(trialDurationDays) * 24 * 60 * 60
    }
}

enum EntitlementKeychain {
    private static let service = "com.docbaran.donorman.purchases"
    private static let account = "verified-entitlement"

    static func save(_ snapshot: EntitlementSnapshot) {
        guard let data = try? JSONSerialization.data(withJSONObject: snapshot.asDictionary()) else { return }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(add as CFDictionary, nil)
    }

    static func load() -> EntitlementSnapshot? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data,
              let payload = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        return EntitlementSnapshot.fromDictionary(payload, source: "keychain")
    }
}

enum StorePurchasesEngine {
    static let iso = ISO8601DateFormatter()

    static func verified<T>(_ result: VerificationResult<T>) throws -> T {
        switch result {
        case .unverified(_, let error):
            throw error
        case .verified(let value):
            return value
        }
    }

    static func products() async throws -> [PurchaseProductInfo] {
        let ids = [PurchaseConfig.trialProductId, PurchaseConfig.unlockProductId]
        let products = try await Product.products(for: ids)
        return products.map { product in
            PurchaseProductInfo(
                id: product.id,
                displayName: product.displayName,
                description: product.description,
                displayPrice: product.displayPrice,
                price: NSDecimalNumber(decimal: product.price).doubleValue
            )
        }
    }

    static func evaluate(now: Date = Date()) async -> EntitlementSnapshot {
        var unlockOwned = false
        var trialOwned = false
        var trialStart: Date?

        do {
            for await result in Transaction.currentEntitlements {
                let transaction = try verified(result)
                if transaction.revocationDate != nil { continue }
                if transaction.productID == PurchaseConfig.unlockProductId {
                    unlockOwned = true
                }
                if transaction.productID == PurchaseConfig.trialProductId {
                    trialOwned = true
                    // originalPurchaseDate survives delete and reinstall for this Apple Account.
                    trialStart = transaction.originalPurchaseDate
                }
            }
        } catch {
            if let cached = EntitlementKeychain.load() {
                return refreshedCache(cached, now: now)
            }
            return EntitlementSnapshot(
                status: "unknown",
                hasAccess: false,
                trialStartedAt: nil,
                trialExpiresAt: nil,
                daysRemaining: nil,
                unlockOwned: false,
                trialOwned: false,
                source: "storekit",
                message: "Could not verify App Store purchases."
            )
        }

        let snapshot = snapshotFrom(
            unlockOwned: unlockOwned,
            trialOwned: trialOwned,
            trialStart: trialStart,
            now: now,
            source: "storekit"
        )
        EntitlementKeychain.save(snapshot)
        return snapshot
    }

    static func snapshotFrom(
        unlockOwned: Bool,
        trialOwned: Bool,
        trialStart: Date?,
        now: Date,
        source: String
    ) -> EntitlementSnapshot {
        if unlockOwned {
            return EntitlementSnapshot(
                status: "unlocked",
                hasAccess: true,
                trialStartedAt: trialStart.map { iso.string(from: $0) },
                trialExpiresAt: nil,
                daysRemaining: nil,
                unlockOwned: true,
                trialOwned: trialOwned,
                source: source,
                message: nil
            )
        }

        guard trialOwned, let trialStart else {
            return EntitlementSnapshot(
                status: "none",
                hasAccess: false,
                trialStartedAt: nil,
                trialExpiresAt: nil,
                daysRemaining: nil,
                unlockOwned: false,
                trialOwned: false,
                source: source,
                message: nil
            )
        }

        let expires = trialStart.addingTimeInterval(PurchaseConfig.trialDuration)
        let remaining = expires.timeIntervalSince(now)
        let active = remaining > 0
        let days = active ? Int(ceil(remaining / (24 * 60 * 60))) : 0
        return EntitlementSnapshot(
            status: active ? "trial" : "expired",
            hasAccess: active,
            trialStartedAt: iso.string(from: trialStart),
            trialExpiresAt: iso.string(from: expires),
            daysRemaining: days,
            unlockOwned: false,
            trialOwned: true,
            source: source,
            message: nil
        )
    }

    /// Offline cache may keep a previously verified unlock or trial, but trial expiry is recomputed from the stored StoreKit start date.
    static func refreshedCache(_ cached: EntitlementSnapshot, now: Date) -> EntitlementSnapshot {
        if cached.unlockOwned {
            var copy = cached
            copy.source = "keychain"
            copy.hasAccess = true
            copy.status = "unlocked"
            return copy
        }
        guard cached.trialOwned, let startRaw = cached.trialStartedAt, let start = iso.date(from: startRaw) else {
            var copy = cached
            copy.source = "keychain"
            return copy
        }
        return snapshotFrom(
            unlockOwned: false,
            trialOwned: true,
            trialStart: start,
            now: now,
            source: "keychain"
        )
    }

    static func purchase(productId: String) async -> (outcome: String, message: String?, entitlement: EntitlementSnapshot) {
        do {
            let products = try await Product.products(for: [productId])
            guard let product = products.first else {
                let entitlement = await evaluate()
                return ("unavailable", "This purchase is not available from the App Store yet.", entitlement)
            }
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                let transaction = try verified(verification)
                await transaction.finish()
                let entitlement = await evaluate()
                return ("purchased", nil, entitlement)
            case .userCancelled:
                return ("cancelled", "Purchase cancelled.", await evaluate())
            case .pending:
                var entitlement = await evaluate()
                entitlement.status = entitlement.hasAccess ? entitlement.status : "pending"
                entitlement.message = "Purchase is pending approval."
                return ("pending", entitlement.message, entitlement)
            @unknown default:
                return ("failed", "Purchase could not be completed.", await evaluate())
            }
        } catch {
            return ("failed", error.localizedDescription, await evaluate())
        }
    }

    static func restore() async -> (outcome: String, message: String?, entitlement: EntitlementSnapshot) {
        do {
            try await AppStore.sync()
            let entitlement = await evaluate()
            if entitlement.unlockOwned || entitlement.trialOwned {
                return ("purchased", "Purchases restored.", entitlement)
            }
            return ("failed", "No previous purchases were found for this Apple Account.", entitlement)
        } catch {
            let entitlement = await evaluate()
            return ("failed", error.localizedDescription, entitlement)
        }
    }
}
