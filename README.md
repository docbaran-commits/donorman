# DonorMan

Phone-first predicted heart mass (PHM) matching for heart transplant sizing.

**Say it or type it.** Tell DonorMan the sex, age, height, and weight of the **donor** and the **recipient** in any order, or enter them on the built-in keypad, starting with whichever comes first. Height and weight units are independent — for example feet/inches with kilograms, or centimeters with pounds.

## What it shows

- The answer first: donor ÷ recipient PHM ratio, with the verdict in words
- Percent difference vs recipient (UNOS online calculator convention)
- Caution when PHM is undersized (&lt; 0.86), severely undersized (&lt; 0.75) or oversized (&gt; 1.2)
- Predicted heart mass (LV + RV), BMI and body surface area (DuBois) for each person
- Donor ÷ recipient body weight
- Up to three donors and three recipients, by name, with a table of every pair
- A picture of all of it to send to colleagues, with or without names (`src/lib/picture.ts`)

Nothing is pre-filled, out-of-range numbers are refused rather than adjusted, and any label with a dotted line explains itself when tapped. Colors follow the device’s light or dark setting.

Formulas follow the adult MESA-based equations used by UNOS / ISHLT PHM calculators.

## Talking to DonorMan

On iOS 26 or later DonorMan listens and talks back: it reads back what it heard, asks for whatever is missing, and gives the PHM ratio once the values are confirmed. It never advises. Everything happens on the phone.

- `src/lib/voice/` — what the words mean (`understand.ts`), what to say next (`talk.ts`), and taking turns (`assistant.ts`). No phone needed, so all of it is tested with `npm test`.
- `ios/App/App/Voice/` — Apple’s on-device `SpeechAnalyzer` and the phone’s voices, connected through `src/lib/voice/iphone.ts`.

## Trial and purchase

The App Store app has a 30-day trial and a one-time purchase, through StoreKit 2 and without a server. The browser version has neither.

- `src/lib/license-config.ts` — DonorMan’s product names, trial length and wording. The price is set only in App Store Connect.
- `src/licensing/` and `ios/App/App/Licensing/` — the module, which knows nothing about DonorMan. [How it works and how to reuse it](src/licensing/docs/README.md), [testing](src/licensing/docs/TESTING.md).
- [`app-store/IN_APP_PURCHASE.md`](app-store/IN_APP_PURCHASE.md) — setting up the two products.

To look at the screens, run `npm run dev` and add `?license=welcome` to the address. Other choices are in `src/licensing/testing/preview.ts`.

## Run locally

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:43210](http://127.0.0.1:43210).

## GitHub Pages (PWA)

Live site: [https://docbaran-commits.github.io/donorman/](https://docbaran-commits.github.io/donorman/)

On iPhone: open in **Safari** → Share → **Add to Home Screen**.

Pages are published from the `docs/` folder on `main`.

## App Store / TestFlight (Codemagic)

DonorMan’s native shell is a Capacitor iOS app (`ios/`) with bundle ID **`com.docbaran.donorman`**.  
`codemagic.yaml` builds that app and uploads the IPA to **TestFlight**.

### One-time Apple + Codemagic setup

1. **App Store Connect**
   - Create a new iOS app with bundle ID `com.docbaran.donorman` and name **DonorMan**.
   - Note the numeric **Apple ID** on the App Information page.
2. **App Store Connect API key**
   - Users and Access → Integrations → App Store Connect API → **+**.
   - Access: **App Manager**. Download the `.p8` once; copy **Issuer ID** and **Key ID**.
3. **Codemagic → Team settings → Integrations → Developer Portal → Manage keys**
   - Add the API key (name it e.g. `Codemagic` — must match `integrations.app_store_connect` in `codemagic.yaml`).
4. **Code signing in Codemagic**
   - Team settings → codemagic.yaml settings → Code signing identities.
   - Generate or upload an **Apple Distribution** certificate.
   - Fetch or create an **App Store** provisioning profile for `com.docbaran.donorman`.
5. **Edit `codemagic.yaml`**
   - Set `APP_STORE_APPLE_ID` to your app’s numeric Apple ID.
   - If your Developer Portal key name is not `Codemagic`, change `integrations.app_store_connect`.
6. **Add the GitHub repo in Codemagic**, then in that app’s settings create the **webhook** so that tags can start builds.

### Send a build to TestFlight

Push a tag that starts with `testflight-` on the commit you want, on any branch:

```bash
git tag testflight-2026-12-25-1
git push origin testflight-2026-12-25-1
```

Codemagic runs the tests, builds that commit, picks the next build number, and uploads it. Ordinary pushes never start a build. The workflow **DonorMan → TestFlight** can also be started by hand in Codemagic.

After a green build, the IPA appears in App Store Connect → TestFlight (processing can take a few minutes).

### App Store listing assets

Screenshots, 1024 icon, listing copy, and privacy policy live in [`app-store/`](app-store/).  
See [`app-store/README.md`](app-store/README.md) for the Connect upload checklist.  
Privacy Policy URL: [https://docbaran-commits.github.io/donorman/privacy/](https://docbaran-commits.github.io/donorman/privacy/)

### Local iOS project (Mac + Xcode)

```bash
npm install
npm run build:ios
npx cap open ios
```

## Scripts

- `npm run dev` — local web app on port 43210
- `npm run test` — PHM / unit checks
- `npm run lint` — lint
- `npm run build` — static export (set `NEXT_PUBLIC_BASE_PATH=/donorman` for Pages)
- `npm run build:ios` — static export without basePath + `cap sync ios`
