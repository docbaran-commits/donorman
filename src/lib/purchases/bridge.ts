import { Capacitor, registerPlugin } from "@capacitor/core"

import { PURCHASE_CONFIG } from "./config"
import { webEntitlement } from "./entitlement"
import type {
  EntitlementSnapshot,
  PurchaseResult,
  StoreProduct,
} from "./types"

type StorePurchasesPlugin = {
  configure(options: {
    trialProductId: string
    unlockProductId: string
    trialDurationDays: number
  }): Promise<void>
  getProducts(): Promise<{ products: StoreProduct[] }>
  getEntitlement(): Promise<EntitlementSnapshot>
  startTrial(): Promise<PurchaseResult>
  purchaseUnlock(): Promise<PurchaseResult>
  restorePurchases(): Promise<PurchaseResult>
  addListener(
    eventName: "entitlementChanged",
    listener: (entitlement: EntitlementSnapshot) => void
  ): Promise<{ remove: () => Promise<void> }>
}

const StorePurchases = registerPlugin<StorePurchasesPlugin>("StorePurchases")

export function isNativeIosPurchaseHost() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios"
}

async function ensureConfigured() {
  await StorePurchases.configure({
    trialProductId: PURCHASE_CONFIG.trialProductId,
    unlockProductId: PURCHASE_CONFIG.unlockProductId,
    trialDurationDays: PURCHASE_CONFIG.trialDurationDays,
  })
}

export async function loadEntitlement(): Promise<EntitlementSnapshot> {
  if (!isNativeIosPurchaseHost()) return webEntitlement()
  await ensureConfigured()
  return StorePurchases.getEntitlement()
}

export async function loadProducts(): Promise<StoreProduct[]> {
  if (!isNativeIosPurchaseHost()) return []
  await ensureConfigured()
  const { products } = await StorePurchases.getProducts()
  return products
}

export async function startTrial(): Promise<PurchaseResult> {
  await ensureConfigured()
  return StorePurchases.startTrial()
}

export async function purchaseUnlock(): Promise<PurchaseResult> {
  await ensureConfigured()
  return StorePurchases.purchaseUnlock()
}

export async function restorePurchases(): Promise<PurchaseResult> {
  await ensureConfigured()
  return StorePurchases.restorePurchases()
}

export async function onEntitlementChanged(
  listener: (entitlement: EntitlementSnapshot) => void
) {
  if (!isNativeIosPurchaseHost()) {
    return { remove: async () => {} }
  }
  return StorePurchases.addListener("entitlementChanged", listener)
}
