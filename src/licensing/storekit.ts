import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core"

import type { LicenseStore, StoreAnswer } from "./license-manager.ts"
import type { LicenseConfig, StoreFacts } from "./policy.ts"

/** The other end is `ios/App/App/Licensing/LicensingPlugin.swift`. */
type LicensingPlugin = {
  configure(options: {
    trialProductId: string
    lifetimeProductId: string
    trialDays: number
    reminderTitle: string
    reminderBody: string
  }): Promise<void>
  read(): Promise<StoreFacts>
  price(): Promise<{ price: string | null }>
  buy(options: { which: "trial" | "lifetime" }): Promise<StoreAnswer>
  restore(): Promise<StoreAnswer>
  dismissReminder(): Promise<void>
  notify(options: { at: number; ask: boolean }): Promise<{ on: boolean }>
  cancelNotification(): Promise<void>
  addListener(event: "licenseChanged", listener: () => void): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<LicensingPlugin>("Licensing")

/** Purchases exist only in the iPhone and iPad app. */
export const hasAppStore = () => Capacitor.getPlatform() === "ios"

export function appStore(config: LicenseConfig): LicenseStore {
  // Nothing about the user's work goes into the notification, only the name of the app.
  const ready = plugin.configure({
    trialProductId: config.trialProductId,
    lifetimeProductId: config.lifetimeProductId,
    trialDays: config.trialDays,
    reminderTitle: `Your ${config.appName} trial ends in ${config.reminderDays} days`,
    reminderBody: `A one-time purchase keeps ${config.appName} available. There is no automatic charge.`,
  })
  // Every call below waits for it and reports the failure.
  ready.catch(() => {})

  return {
    read: () => ready.then(() => plugin.read()),
    price: () => ready.then(() => plugin.price()).then(({ price }) => price),
    buy: (which) => ready.then(() => plugin.buy({ which })),
    restore: () => ready.then(() => plugin.restore()),
    dismissReminder: () => ready.then(() => plugin.dismissReminder()),
    notify: (at, ask) => ready.then(() => plugin.notify({ at, ask })).then(({ on }) => on),
    cancelNotification: () => ready.then(() => plugin.cancelNotification()),
    onChange(listener) {
      const handle = plugin.addListener("licenseChanged", listener)
      return () => void handle.then((h) => h.remove(), () => {})
    },
  }
}
