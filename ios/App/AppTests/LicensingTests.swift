import StoreKitTest
import XCTest

@testable import App

/// Checks the App Store side with Apple's own test store and `Products.storekit`. The rules
/// themselves are tested by `npm test`. Runs on a simulator only; see
/// `src/licensing/docs/TESTING.md`.
@MainActor
final class LicensingTests: XCTestCase {
    private let products = LicenseProducts(
        trial: "com.docbaran.donorman.trial30",
        lifetime: "com.docbaran.donorman.lifetime"
    )
    private var session: SKTestSession!
    private var vault: LicenseVault!

    override func setUp() async throws {
        session = try SKTestSession(configurationFileNamed: "Products")
        session.resetToDefaultState()
        session.clearTransactions()
        session.disableDialogs = true
        vault = LicenseVault(service: "licensing.tests.\(UUID().uuidString)")
    }

    override func tearDown() async throws {
        session.clearTransactions()
        vault.clear()
    }

    private func store(clock: @escaping () -> Date = { Date() }) -> LicenseStore {
        LicenseStore(products: products, vault: vault, clock: clock)
    }

    func testNothingBoughtYet() async {
        let facts = await store().read()
        XCTAssertEqual(facts.lifetime, .none)
        XCTAssertNil(facts.trialStartedAt)
        XCTAssertFalse(facts.unverified)
    }

    func testTrialStartsOnceAndSurvivesReinstalling() async {
        let first = await store().startTrial()
        XCTAssertEqual(first, .done)
        let started = await store().read().trialStartedAt
        XCTAssertNotNil(started)

        // Even with nothing left on the phone, Apple's date is the same.
        vault.clear()
        let again = await store().startTrial()
        XCTAssertEqual(again, .done)
        let after = await store().read().trialStartedAt
        XCTAssertEqual(after, started)
    }

    func testPurchaseIsRemembered() async {
        let outcome = await store().buyLifetime()
        XCTAssertEqual(outcome, .done)
        let facts = await store().read()
        XCTAssertEqual(facts.lifetime, .owned)
        XCTAssertTrue(vault.load().lifetime)
    }

    func testRefundTakesAccessBack() async throws {
        _ = await store().buyLifetime()
        let sale = try XCTUnwrap(session.allTransactions().first)
        try session.refundTransaction(identifier: UInt(sale.identifier))
        for _ in 0..<50 {
            if await store().read().lifetime == .revoked { break }
            try await Task.sleep(nanoseconds: 100_000_000)
        }
        let facts = await store().read()
        XCTAssertEqual(facts.lifetime, .revoked)
        XCTAssertFalse(vault.load().lifetime)
    }

    func testAskToBuyWaits() async {
        session.askToBuyEnabled = true
        let outcome = await store().buyLifetime()
        XCTAssertEqual(outcome, .pending)
        let facts = await store().read()
        XCTAssertEqual(facts.lifetime, .none)
    }

    func testFailedPurchaseUnlocksNothing() async {
        session.failTransactionsEnabled = true
        let outcome = await store().buyLifetime()
        XCTAssertNotEqual(outcome, .done)
        let facts = await store().read()
        XCTAssertEqual(facts.lifetime, .none)
    }

    func testPriceComesFromTheStore() async throws {
        let price = try await store().price()
        XCTAssertEqual(price?.isEmpty, false)
    }

    func testClockThatWentBackIsNoticed() async {
        _ = await store().startTrial()
        _ = await store(clock: { Date().addingTimeInterval(10 * 86400) }).read()
        let facts = await store().read()
        XCTAssertGreaterThan(facts.latestSeen.timeIntervalSince(facts.now), 9 * 86400)
    }
}
