import Foundation
import StoreKit

struct LicenseProducts {
    let trial: String
    let lifetime: String
}

/// What was found out. `src/licensing/policy.ts` decides what it means.
struct LicenseFacts {
    enum Lifetime: String {
        case owned, revoked, none
    }

    var lifetime = Lifetime.none
    var trialStartedAt: Date?
    var trialRevoked = false
    var unverified = false
    var record = LicenseRecord()
    var now = Date()
    var latestSeen = Date()
}

/// The words are shared with `src/licensing/license-manager.ts`.
enum LicenseOutcome: String {
    case done, cancelled, pending, offline, unavailable, unverified, failed
    case notAllowed = "not-allowed"
}

/// Talks to StoreKit 2. Only transactions whose signature StoreKit verified count.
actor LicenseStore {
    /// A clock may be this far off before it counts as changed. Same as in policy.ts.
    static let clockTolerance: TimeInterval = 24 * 60 * 60

    private let products: LicenseProducts
    private let vault: LicenseVault
    private let clock: () -> Date

    init(products: LicenseProducts, vault: LicenseVault, clock: @escaping () -> Date = { Date() }) {
        self.products = products
        self.vault = vault
        self.clock = clock
    }

    // MARK: Reading

    /// Apple's list on this phone, which StoreKit keeps up to date by itself. Never asks
    /// the user anything, and works without a connection.
    func read() async -> LicenseFacts {
        let (transactions, unverified) = await ourTransactions()
        let lifetime = transactions.filter { $0.productID == products.lifetime }
        let trial = transactions.filter { $0.productID == products.trial }

        var facts = LicenseFacts()
        facts.unverified = unverified
        if lifetime.contains(where: { $0.revocationDate == nil }) {
            facts.lifetime = .owned
        } else if !lifetime.isEmpty {
            facts.lifetime = .revoked
        }
        // The original date stays the same after reinstalling and on other devices.
        facts.trialStartedAt = trial.map(\.originalPurchaseDate).min()
        facts.trialRevoked = !trial.isEmpty && trial.allSatisfy { $0.revocationDate != nil }

        // Nothing below waits, so no other call can change the record in between.
        let now = clock()
        var record = vault.load()
        switch facts.lifetime {
        case .owned:
            record.lifetime = true
            record.verifiedAt = now
        case .revoked:
            record.lifetime = false
        case .none:
            break
        }
        if let started = facts.trialStartedAt {
            record.trialStartedAt = started
        }
        let known = transactions.map(\.signedDate) + [record.latestSeen, facts.trialStartedAt].compactMap { $0 }
        facts.now = now
        facts.latestSeen = known.max() ?? now
        record.latestSeen = max(facts.latestSeen, now)
        vault.save(record)
        facts.record = record
        return facts
    }

    private func ourTransactions() async -> (verified: [Transaction], unverified: Bool) {
        var results: [VerificationResult<Transaction>] = []
        // `all` also holds what was refunded, which `currentEntitlements` leaves out.
        for await result in Transaction.all {
            results.append(result)
        }
        for await result in Transaction.currentEntitlements {
            results.append(result)
        }
        var verified: [Transaction] = []
        var unverified = false
        for result in results {
            switch result {
            case .verified(let transaction):
                if isOurs(transaction) { verified.append(transaction) }
            case .unverified(let transaction, _):
                if isOurs(transaction) { unverified = true }
            }
        }
        return (verified, unverified)
    }

    private func isOurs(_ transaction: Transaction) -> Bool {
        transaction.appBundleID == Bundle.main.bundleIdentifier
            && [products.trial, products.lifetime].contains(transaction.productID)
    }

    /// The price as the App Store shows it in the user's country. nil if it is not for sale.
    func price() async throws -> String? {
        try await Product.products(for: [products.lifetime]).first?.displayPrice
    }

    // MARK: Buying

    func startTrial() async -> LicenseOutcome {
        let facts = await read()
        // It can only ever start once.
        if facts.trialStartedAt != nil || facts.record.trialStartedAt != nil { return .done }
        return await buy(products.trial)
    }

    func buyLifetime() async -> LicenseOutcome {
        if await read().lifetime == .owned { return .done }
        return await buy(products.lifetime)
    }

    private func buy(_ id: String) async -> LicenseOutcome {
        guard AppStore.canMakePayments else { return .notAllowed }
        do {
            guard let product = try await Product.products(for: [id]).first else { return .unavailable }
            switch try await product.purchase() {
            case .success(let result):
                return await receive(result) ? .done : .unverified
            case .userCancelled:
                return .cancelled
            case .pending:
                return .pending
            @unknown default:
                return .failed
            }
        } catch {
            return Self.outcome(of: error)
        }
    }

    /// Something was bought here or elsewhere, approved, refunded or taken back.
    /// Returns whether it could be verified. If not, it is not finished either, so that
    /// StoreKit offers it again.
    @discardableResult
    func receive(_ result: VerificationResult<Transaction>) async -> Bool {
        guard case .verified(let transaction) = result, isOurs(transaction) else { return false }
        if transaction.revocationDate == nil {
            // Written down at once, in case the list takes a moment to show it.
            var record = vault.load()
            if transaction.productID == products.lifetime {
                record.lifetime = true
                record.verifiedAt = clock()
            } else {
                record.trialStartedAt = transaction.originalPurchaseDate
            }
            vault.save(record)
            if transaction.productID == products.lifetime { LicenseReminder.cancel() }
        }
        await transaction.finish()
        return true
    }

    // MARK: Restoring

    /// Asks Apple for everything again. Only after a tap, because it may ask for a password.
    func restore() async -> LicenseOutcome {
        let facts = await read()
        let clockWentBack = facts.now < facts.latestSeen.addingTimeInterval(-Self.clockTolerance)
        do {
            if clockWentBack, #available(iOS 16.0, *) {
                guard case .verified(let app) = try await AppTransaction.refresh() else { return .unverified }
                confirmClock(with: app.signedDate)
                if !facts.record.lifetime { return .done }
            }
            try await AppStore.sync()
        } catch {
            return Self.outcome(of: error)
        }
        let (transactions, _) = await ourTransactions()
        if let signed = transactions.map(\.signedDate).max() { confirmClock(with: signed) }
        // Apple has answered. A purchase that is not in the list now is not remembered either.
        var record = vault.load()
        record.lifetime = transactions.contains {
            $0.productID == products.lifetime && $0.revocationDate == nil
        }
        vault.save(record)
        return .done
    }

    /// Apple's signature carries the real time. If the phone agrees with it, whatever the
    /// phone believed before was wrong.
    private func confirmClock(with signed: Date) {
        let now = clock()
        guard abs(signed.timeIntervalSince(now)) < Self.clockTolerance else { return }
        var record = vault.load()
        record.latestSeen = max(signed, now)
        vault.save(record)
    }

    func dismissReminder() {
        var record = vault.load()
        record.reminderDismissed = true
        vault.save(record)
    }

    private static func outcome(of error: Error) -> LicenseOutcome {
        if let error = error as? StoreKitError {
            switch error {
            case .userCancelled: return .cancelled
            case .networkError: return .offline
            case .notAvailableInStorefront: return .unavailable
            default: return .failed
            }
        }
        if let error = error as? Product.PurchaseError {
            switch error {
            case .purchaseNotAllowed: return .notAllowed
            case .productUnavailable: return .unavailable
            default: return .failed
            }
        }
        return error is URLError ? .offline : .failed
    }
}
