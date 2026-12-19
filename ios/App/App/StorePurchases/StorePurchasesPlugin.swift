import Capacitor
import Foundation
import StoreKit

@objc(StorePurchasesPlugin)
public class StorePurchasesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "StorePurchasesPlugin"
    public let jsName = "StorePurchases"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getProducts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getEntitlement", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startTrial", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchaseUnlock", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restorePurchases", returnType: CAPPluginReturnPromise),
    ]

    private var updatesTask: Task<Void, Never>?

    public override func load() {
        updatesTask = Task { [weak self] in
            for await update in Transaction.updates {
                guard let self else { return }
                if let transaction = try? StorePurchasesEngine.verified(update) {
                    await transaction.finish()
                }
                let snapshot = await StorePurchasesEngine.evaluate()
                self.notifyListeners("entitlementChanged", data: snapshot.asDictionary())
            }
        }
    }

    deinit {
        updatesTask?.cancel()
    }

    @objc func configure(_ call: CAPPluginCall) {
        if let trial = call.getString("trialProductId"), !trial.isEmpty {
            PurchaseConfig.trialProductId = trial
        }
        if let unlock = call.getString("unlockProductId"), !unlock.isEmpty {
            PurchaseConfig.unlockProductId = unlock
        }
        if let days = call.getInt("trialDurationDays"), days > 0 {
            PurchaseConfig.trialDurationDays = days
        }
        call.resolve()
    }

    @objc func getProducts(_ call: CAPPluginCall) {
        Task {
            do {
                let products = try await StorePurchasesEngine.products()
                call.resolve([
                    "products": products.map { product in
                        [
                            "id": product.id,
                            "displayName": product.displayName,
                            "description": product.description,
                            "displayPrice": product.displayPrice,
                            "price": product.price,
                        ]
                    },
                ])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func getEntitlement(_ call: CAPPluginCall) {
        Task {
            let snapshot = await StorePurchasesEngine.evaluate()
            call.resolve(snapshot.asDictionary())
        }
    }

    @objc func startTrial(_ call: CAPPluginCall) {
        Task {
            let current = await StorePurchasesEngine.evaluate()
            if current.trialOwned || current.unlockOwned {
                call.resolve([
                    "outcome": "purchased",
                    "message": "Trial already started for this Apple Account.",
                    "entitlement": current.asDictionary(),
                ])
                return
            }
            let result = await StorePurchasesEngine.purchase(productId: PurchaseConfig.trialProductId)
            call.resolve([
                "outcome": result.outcome,
                "message": result.message as Any,
                "entitlement": result.entitlement.asDictionary(),
            ])
        }
    }

    @objc func purchaseUnlock(_ call: CAPPluginCall) {
        Task {
            let result = await StorePurchasesEngine.purchase(productId: PurchaseConfig.unlockProductId)
            call.resolve([
                "outcome": result.outcome,
                "message": result.message as Any,
                "entitlement": result.entitlement.asDictionary(),
            ])
        }
    }

    @objc func restorePurchases(_ call: CAPPluginCall) {
        Task {
            let result = await StorePurchasesEngine.restore()
            call.resolve([
                "outcome": result.outcome,
                "message": result.message as Any,
                "entitlement": result.entitlement.asDictionary(),
            ])
        }
    }
}
