import Foundation
import UserNotifications

/// The one notification near the end of the trial. It is set up on this phone, without a
/// server, and only after the user asked for it. It never says anything about their work.
enum LicenseReminder {
    private static let identifier = "licensing.trial-reminder"

    /// Returns whether the phone will show it. Without `ask`, it only moves a notification
    /// that was asked for before.
    static func schedule(at date: Date, title: String, body: String, ask: Bool) async -> Bool {
        let center = UNUserNotificationCenter.current()
        if ask {
            let allowed = try? await center.requestAuthorization(options: [.alert, .sound])
            guard allowed == true else { return false }
        } else {
            let waiting = await center.pendingNotificationRequests()
            guard waiting.contains(where: { $0.identifier == identifier }) else { return false }
        }
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        let when = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
        let trigger = UNCalendarNotificationTrigger(dateMatching: when, repeats: false)
        let request = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)
        do {
            try await center.add(request)
            return true
        } catch {
            return false
        }
    }

    static func cancel() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [identifier])
        center.removeDeliveredNotifications(withIdentifiers: [identifier])
    }
}
