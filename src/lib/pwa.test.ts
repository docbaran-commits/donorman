import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { detectPlatform, DONORMAN_PUBLIC_URL, shareAppText } from "./pwa.ts"

describe("pwa helpers", () => {
  it("detects iOS and iPadOS user agents", () => {
    assert.equal(detectPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), "ios")
    assert.equal(detectPlatform("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)"), "ios")
  })

  it("detects Android and desktop", () => {
    assert.equal(detectPlatform("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0"), "android")
    assert.equal(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/120.0.0.0"), "desktop")
  })

  it("exposes the public share URL", () => {
    assert.match(DONORMAN_PUBLIC_URL, /^https:\/\/docbaran-commits\.github\.io\/donorman\/$/)
    assert.equal(shareAppText().url, DONORMAN_PUBLIC_URL)
    assert.equal(shareAppText().title, "DonorMan")
  })
})
