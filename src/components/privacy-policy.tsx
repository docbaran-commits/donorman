import type { ReactNode } from "react"

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[1.15rem] font-bold">{title}</h2>
      {children}
    </section>
  )
}

/**
 * The same text on its own web page and inside the app, where it needs no
 * connection. Keep app-store/PRIVACY.md in step.
 */
export function PrivacyPolicy() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 text-[1.02rem] leading-relaxed">
      <p className="text-[0.875rem] text-muted">
        Effective date: December 26, 2026 · App ID{" "}
        <code className="rounded bg-key px-1.5 py-0.5">com.docbaran.donorman</code>
      </p>

      <Section title="Summary">
        <p>
          DonorMan is a clinical calculator. It does <strong>not</strong> collect, store, sell, or
          share personal data. Calculations run on your device, and so does speech recognition.
          Nothing you type or say leaves it unless you send a picture of the results yourself. There
          is no account, no login, and no analytics.
        </p>
      </Section>

      <Section title="Information the app does not collect">
        <p>DonorMan does not collect:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Names, contact details, or identifiers</li>
          <li>Health records or patient identifiers</li>
          <li>Recordings of your voice, or the text made from them</li>
          <li>Location, photos, contacts, or camera data</li>
          <li>Usage analytics, crash reports, or advertising IDs</li>
          <li>
            Payment card numbers. Optional App Store purchases are handled by Apple; DonorMan does
            not receive card details
          </li>
        </ul>
      </Section>

      <Section title="Information you enter">
        <p>
          You may type or say the sex, age, height, and weight of recipients and donors so the app
          can compute predicted heart mass (PHM), BMI, and body surface area. You may also give each
          of them a name. A name is optional, free text for your own use.
        </p>
        <p>Those values, including names:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Stay on your device for the current session</li>
          <li>Are not uploaded to a server</li>
          <li>Are not sent to the publisher</li>
          <li>Are not saved to iCloud, HealthKit, or any cloud account by DonorMan</li>
          <li>Are discarded when you leave or quit the app (the app does not persist them)</li>
        </ul>
      </Section>

      <Section title="Talking to DonorMan">
        <p>
          On iOS 26 or later you can speak instead of type. The app uses the microphone only after
          you tap the microphone button, and it asks for your permission first.
        </p>
        <p>
          Your speech is turned into text on your device by Apple’s on-device speech recognition.
          DonorMan does not record it. Neither the sound nor the text is sent to the publisher, to
          Apple, or to any other service.
        </p>
      </Section>

      <Section title="Sending the results">
        <p>
          You can send a picture of the results. It is made on your device, it shows the values you
          entered, and you choose whether it shows the names. It goes only where you send it, with
          the app you pick, such as Messages or Mail. The publisher does not receive it.
        </p>
      </Section>

      <Section title="Network use">
        <p>
          PHM, BMI, and BSA are computed locally. DonorMan does not require a network connection to
          calculate results.
        </p>
        <p>
          The first time you talk to DonorMan, your device may download a speech model from Apple.
          That download contains nothing you entered or said.
        </p>
        <p>
          The optional web / PWA version may load static assets from the hosting site when you open
          it in a browser. That hosting provider may see standard web server logs (for example IP
          address and user agent), which DonorMan does not control or combine with calculator
          inputs.
        </p>
      </Section>

      <Section title="Third parties">
        <p>
          DonorMan does not integrate advertising SDKs, analytics SDKs, social login, or
          crash-reporting services.
        </p>
        <p>
          The iOS app can offer a free trial and a one-time unlock through Apple In-App Purchase.
          Apple processes that purchase. Calculator inputs, including sex, age, height, weight, and
          names, are not sent to Apple or to any purchase or analytics service.
        </p>
        <p>
          DonorMan keeps a small record of the trial and the purchase in this device’s Keychain, so
          that they work without a connection. It holds dates and whether you purchased, and
          nothing you entered. It can stay on the device after the app is deleted. If you turn on
          the trial reminder, your device shows one notification, without anything you entered.
        </p>
      </Section>

      <Section title="Children">
        <p>
          DonorMan is intended for clinicians and other adults involved in transplant sizing. It is
          not directed at children under 13, and it does not knowingly collect children’s data.
        </p>
      </Section>

      <Section title="Medical disclaimer">
        <p>
          DonorMan is a calculation aid for adult heart-transplant size matching. It is not a
          medical device diagnosis tool, not a substitute for clinical judgment or institutional
          protocols, and not validated for pediatric recipients.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          If this policy changes, the updated text will be posted at the Privacy Policy address
          shown in the App Store, with a revised effective date.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          GitHub issues:{" "}
          <a
            className="font-semibold text-recipient underline underline-offset-2"
            href="https://github.com/docbaran-commits/donorman/issues"
            target="_blank"
            rel="noreferrer"
          >
            docbaran-commits/donorman
          </a>
        </p>
      </Section>
    </div>
  )
}
