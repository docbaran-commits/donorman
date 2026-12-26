import Capacitor
import Foundation
import StoreKit

/// Connects the screens to the App Store. `src/licensing/storekit.ts` is the other end.
/// Nothing in this folder knows which app it is in.
@objc(LicensingPlugin)
public class LicensingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LicensingPlugin"
    public let jsName = "Licensing"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "price", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "buy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "dismissReminder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "notify", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelNotification", returnType: CAPPluginReturnPromise),
    ]

    private var store: LicenseStore?
    private var reminder = (title: "", body: "")
    private var updates: Task<Void, Never>?

    deinit {
        updates?.cancel()
    }

    /// The first call from the page, right at launch. Which app this is comes from there.
    @objc func configure(_ call: CAPPluginCall) {
        guard let trial = call.getString("trialProductId"), !trial.isEmpty,
              let lifetime = call.getString("lifetimeProductId"), !lifetime.isEmpty
        else {
            call.reject("The products are missing")
            return
        }
        reminder = (call.getString("reminderTitle") ?? "", call.getString("reminderBody") ?? "")
        let vault = LicenseVault(service: "\(Bundle.main.bundleIdentifier ?? "app").licensing")
        let store = LicenseStore(products: LicenseProducts(trial: trial, lifetime: lifetime), vault: vault)
        self.store = store
        updates?.cancel()
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                await store.receive(result)
                self?.notifyListeners("licenseChanged", data: [:])
            }
        }
        call.resolve()
    }

    @objc func read(_ call: CAPPluginCall) {
        run(call) { store in
            Self.payload(await store.read())
        }
    }

    @objc func price(_ call: CAPPluginCall) {
        run(call) { store in
            let price = try await store.price()
            return ["price": price.map { $0 as Any } ?? NSNull()]
        }
    }

    @objc func buy(_ call: CAPPluginCall) {
        let trial = call.getString("which") == "trial"
        run(call) { store in
            let outcome = trial ? await store.startTrial() : await store.buyLifetime()
            return ["outcome": outcome.rawValue, "facts": Self.payload(await store.read())]
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        run(call) { store in
            let outcome = await store.restore()
            return ["outcome": outcome.rawValue, "facts": Self.payload(await store.read())]
        }
    }

    @objc func dismissReminder(_ call: CAPPluginCall) {
        run(call) { store in
            await store.dismissReminder()
            return [:]
        }
    }

    @objc func notify(_ call: CAPPluginCall) {
        guard let at = call.getDouble("at") else {
            call.reject("The time is missing")
            return
        }
        let ask = call.getBool("ask") ?? false
        let (title, body) = reminder
        Task {
            let date = Date(timeIntervalSince1970: at / 1000)
            let on = await LicenseReminder.schedule(at: date, title: title, body: body, ask: ask)
            call.resolve(["on": on])
        }
    }

    @objc func cancelNotification(_ call: CAPPluginCall) {
        LicenseReminder.cancel()
        call.resolve()
    }

    private func run(
        _ call: CAPPluginCall,
        _ work: @escaping (LicenseStore) async throws -> [String: Any]
    ) {
        guard let store else {
            call.reject("Not ready")
            return
        }
        Task {
            do {
                call.resolve(try await work(store))
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    /// `StoreFacts` in `src/licensing/policy.ts`.
    private static func payload(_ facts: LicenseFacts) -> [String: Any] {
        func milliseconds(_ date: Date?) -> Any {
            guard let date else { return NSNull() }
            return (date.timeIntervalSince1970 * 1000).rounded()
        }
        let record = facts.record
        var remembered: Any = NSNull()
        if record.lifetime || record.trialStartedAt != nil {
            remembered = [
                "lifetime": record.lifetime,
                "trialStartedAt": milliseconds(record.trialStartedAt),
                "verifiedAt": milliseconds(record.verifiedAt ?? Date(timeIntervalSince1970: 0)),
            ] as [String: Any]
        }
        var payload: [String: Any] = [
            "lifetime": facts.lifetime.rawValue,
            "trialStartedAt": milliseconds(facts.trialStartedAt),
            "trialRevoked": facts.trialRevoked,
            "unverified": facts.unverified,
            "remembered": remembered,
            "now": milliseconds(facts.now),
            "latestSeen": milliseconds(facts.latestSeen),
            "reminderDismissed": record.reminderDismissed,
        ]
        #if DEBUG
        // Development builds only: a trial that passes in seconds. See the App scheme.
        if let raw = ProcessInfo.processInfo.environment["LICENSING_TRIAL_SECONDS"],
           let seconds = Double(raw), seconds > 0 {
            payload["shortTrialMs"] = seconds * 1000
        }
        #endif
        return payload
    }
}
