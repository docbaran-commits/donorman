# DonorMan — App Store Connect listing copy

Paste these fields into **App Store Connect → DonorMan → App Store → iOS App**.

## App information

| Field | Value |
| --- | --- |
| Name | DonorMan |
| Subtitle (≤30 chars) | Heart transplant size match |
| Bundle ID | `com.docbaran.donorman` |
| SKU (if needed) | `donorman-ios` |
| Primary category | Medical |
| Secondary category | Utilities (optional) |

**Subtitle character count:** 28

## Promotional text (≤170 chars, updatable anytime)

```
Say it or type it: predicted heart mass (PHM) for every donor and recipient, with caution flags when the graft is undersized or oversized.
```

## Description

```
DonorMan helps transplant clinicians size donor hearts to recipients using predicted heart mass (PHM).

SAY IT OR TYPE IT
Tell DonorMan the sex, age, height, and weight of the donor and the recipient, in any order and in any units. It reads back what it heard, asks for whatever is missing, and gives the PHM ratio out loud in the voice you choose. Or type: a big built-in keypad walks you through eight values.

SEVERAL DONORS, SEVERAL RECIPIENTS
Up to four of each, by name, with a table of every combination. Tap or ask for any pair.

SEND IT TO YOUR COLLEAGUES
One clear picture with every pair and the numbers behind it, with or without names.

WHAT YOU SEE
• Predicted heart mass (LV + RV) for recipient and donor
• BMI and body surface area (DuBois) for each person
• Donor ÷ recipient PHM ratio with a clear size band
• Percent difference vs the recipient (UNOS online calculator convention)
• Caution when PHM is undersized (< 0.86) or oversized (> 1.2)

Built for the middle of the night: the answer stays at the top in large type, and dark mode is easy on the eyes. Tap any label to see what it means.

PRIVATE
Everything happens on your device, speech recognition included. Nothing leaves it unless you send the picture yourself. Talking to DonorMan needs iOS 26 or later.

Formulas follow the adult MESA-based equations used by common UNOS / ISHLT PHM calculators.

IMPORTANT
DonorMan is a clinical calculation aid for adult sizing. It is not a substitute for clinical judgment, institutional protocols, or official listing tools. Not validated for pediatric recipients.
```

## Keywords (≤100 characters, comma-separated, no spaces after commas preferred)

```
heart,transplant,PHM,donor,recipient,sizing,BMI,BSA,cardiac,UNOS,ISHLT,mesa
```

**Keyword character count:** 72

## What’s New (1.0)

```
Initial release of DonorMan for iPhone and iPad.

• Predicted heart mass matching for donor and recipient
• BMI and DuBois BSA for each person
• Undersize / oversize caution bands
• Say it or type it, in light or dark mode
• Up to four donors and four recipients, with a table of every pair
• Send the results as a picture
```

## Support & URLs

Use these until you have custom pages. Privacy Policy is included in this folder and can be published with the GitHub Pages site.

| Field | Suggested value |
| --- | --- |
| Support URL | `https://docbaran-commits.github.io/donorman/` |
| Marketing URL (optional) | `https://docbaran-commits.github.io/donorman/` |
| Privacy Policy URL | `https://docbaran-commits.github.io/donorman/privacy/` |
| Copyright | `© 2026 David Baran` (adjust as needed) |

## Age rating / content

Typical answers for this app:

- No unrestricted web access
- No gambling, contests, or mature themes
- Medical/treatment information: **Yes — infrequent/mild** (clinical calculator)
- No user-generated content, messaging, or location tracking

## App Privacy (nutrition labels)

In **App Store Connect → App Privacy**:

- **Data collection:** Data Not Collected
- No tracking; no linked-to-user data; no used-for-tracking data

Rationale: calculator inputs, optional names, and speech are handled on the device for the session, are not persisted or uploaded, and are never sent to the publisher. Speech uses Apple’s on-device recognition (SpeechAnalyzer). The only thing that can leave the phone is a picture the user chooses to send with the iOS share sheet.

## Review notes (for App Review)

```
DonorMan is a clinical calculator for adult heart-transplant size matching using predicted heart mass (PHM).

No login. No account. No network calls for calculation—values are computed on device.

The app is a free download. On first launch it offers a 30-day trial with every feature, started by the free non-consumable “30-day Trial” (com.docbaran.donorman.trial30). That screen states the length, what stops working afterwards, and the price of permanent access. Permanent access is the non-consumable com.docbaran.donorman.lifetime. There is no subscription and no automatic charge. Restore Purchases is on that screen and under “?” > License & Access. The trial is timed from the original purchase date of the trial transaction.

To try the app by typing: tap Start Free Trial, then “Recipient first” or “Donor first”, then follow the prompts to enter sex, age, height and weight for both. The PHM ratio and its verdict appear at the top when the last value is entered. Tap any value to change it.

To try it by voice (iOS 26 or later): tap “Say it”, allow the microphone, and say “The donor is 40, female, 5 foot 7, 70 kilos. The recipient is 55, male, 5 foot 7, 70 kilos.” DonorMan reads it back and asks whether everything is right. Say “Yes” to hear the PHM ratio. The microphone is used only after that tap, and speech is recognized on the device.

Example: recipient male, 55, 5′7″, 70 kg; donor female, 40, 5′7″, 70 kg gives 0.85, Undersized. Change the donor weight to 80 kg and it reads 0.92, Acceptable size.

The formulas, their sources and the clinical disclaimer are in the guide (the “?” at the top). The privacy policy is at the end of the guide.
```

## Screenshots to upload

> The files below show the earlier slider design. Replace them with the current screens before submitting to the App Store. TestFlight does not need screenshots.

Upload from `screenshots/` in this folder. Match the **Connect tab name**, not the old inch labels.

### iPhone with Dynamic Island (medium display) — **required** — `screenshots/iphone-medium/` (1206×2622)
1. `01-phm-matching.png`
2. `02-size-ok.png`
3. `03-caution.png`

### iPhone with Dynamic Island (large display) — optional — `screenshots/iphone-large/` (1290×2796)
Same three files.

### iPhone with Face ID (large display) — optional — `screenshots/iphone-6.5/` (1242×2688)
Same three files.

### iPad 13" display — **required** — `screenshots/ipad-13/` (2048×2732)
1. `01-phm-matching.png`
2. `02-size-ok.png` (optional)
3. `03-caution.png` (optional)

Do **not** upload `screenshots/marketing/` into Connect (framed marketing art).

## App icon

Upload `icon/AppIcon-1024.png` (1024×1024, no alpha) under **App Store → App Information** if not already provided by the Xcode asset catalog.
