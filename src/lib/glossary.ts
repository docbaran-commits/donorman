/** Plain-language meaning of everything on the calculator, plus its formula. */

export type TermId =
  | "phm-ratio"
  | "heart-mass"
  | "ventricles"
  | "weight-ratio"
  | "bmi"
  | "bsa"
  | "voice"
  | "compare"
  | "label"
  | "share"
  | "privacy"

export type Term = {
  id: TermId
  title: string
  plain: string
  read?: { value: string; meaning: string; tone?: "good" | "caution" }[]
  formula?: string[]
  source?: { text: string; url?: string }[]
}

export const TERMS: Record<TermId, Term> = {
  "phm-ratio": {
    id: "phm-ratio",
    title: "PHM ratio",
    plain:
      "How big the donor heart is predicted to be next to the recipient’s. 1.00 means both hearts have the same predicted mass.",
    read: [
      { value: "0.86 to 1.20", meaning: "Acceptable size", tone: "good" },
      { value: "Below 0.86", meaning: "Undersized: caution", tone: "caution" },
      { value: "Below 0.75", meaning: "Severely undersized", tone: "caution" },
      { value: "Above 1.20", meaning: "Oversized: caution", tone: "caution" },
    ],
    formula: [
      "PHM ratio = donor heart mass ÷ recipient heart mass",
      "% difference = (donor − recipient) ÷ recipient × 100",
    ],
    source: [
      {
        text: "0.86 cutoff: Kransdorf EP et al. J Heart Lung Transplant 2019; 38(2):156–165.",
        url: "https://doi.org/10.1016/j.healun.2018.09.017",
      },
    ],
  },
  "heart-mass": {
    id: "heart-mass",
    title: "Predicted heart mass (PHM)",
    plain:
      "The expected weight of the heart muscle in grams, worked out from sex, age, height and weight. It is an estimate, not a measurement of this heart.",
    formula: ["PHM = left ventricle + right ventricle"],
  },
  ventricles: {
    id: "ventricles",
    title: "Left and right ventricle (LV, RV)",
    plain: "The two parts that add up to the predicted heart mass.",
    formula: [
      "LV (g) = a × height^0.54 × weight^0.61",
      "a = 8.25 male, 6.82 female",
      "RV (g) = a × age^−0.32 × height^1.135 × weight^0.315",
      "a = 11.25 male, 10.59 female",
      "height in metres, weight in kg, age in years",
    ],
    source: [
      {
        text: "LV: Bluemke DA et al. J Am Coll Cardiol 2008; 52(25):2148–2155. MESA.",
        url: "https://doi.org/10.1016/j.jacc.2008.09.014",
      },
      {
        text: "RV: Kawut SM et al. Circulation 2011; 123(22):2542–2551. MESA-RV.",
        url: "https://doi.org/10.1161/CIRCULATIONAHA.110.985515",
      },
    ],
  },
  "weight-ratio": {
    id: "weight-ratio",
    title: "Donor ÷ recipient body weight",
    plain:
      "Donor body weight as a percent of recipient body weight. It compares bodies, not hearts, so it can look fine when the PHM ratio does not.",
    formula: ["donor weight ÷ recipient weight × 100"],
  },
  bmi: {
    id: "bmi",
    title: "Body mass index (BMI)",
    plain: "Body weight relative to height.",
    formula: ["BMI (kg/m²) = weight ÷ height²"],
  },
  bsa: {
    id: "bsa",
    title: "Body surface area (BSA)",
    plain: "Estimated skin surface in square metres, from height and weight.",
    formula: ["BSA (m²) = 0.007184 × weight^0.425 × height in cm^0.725"],
    source: [
      {
        text: "DuBois D & DuBois EF. Archives of Internal Medicine 1916; 17(6):863–871.",
      },
    ],
  },
  voice: {
    id: "voice",
    title: "Talking to DonorMan",
    plain:
      "Tap the microphone and say what you know, in any order and in any units. The microphone is blue while DonorMan is listening. DonorMan reads it back, asks for whatever is missing, and gives the PHM ratio once you say it is right. It needs iOS 26 or later. Some things you can say:",
    read: [
      { value: "“John and Miami”", meaning: "The PHM ratio for that pair" },
      { value: "“Read them all”", meaning: "Every pair, out loud" },
      { value: "“The donor is 41”", meaning: "Changes a value" },
      { value: "“Undo”", meaning: "Takes back the last thing you said" },
      { value: "“Send it”", meaning: "A picture for your colleagues" },
      { value: "“Start over”", meaning: "A new case" },
    ],
  },
  compare: {
    id: "compare",
    title: "Several donors or recipients",
    plain:
      "There is room for four of each. Tap “+ Donor” or “+ Recipient” to add one. The table shows the PHM ratio of every pair: tap a square to see that pair at the top. You can also swipe from one person to the next, or tap A, B, C or D.",
  },
  label: {
    id: "label",
    title: "Names",
    plain:
      "Tap “Add name” to call someone Miami or John, so you can tell them apart and ask for them by name. A name is optional.",
  },
  share: {
    id: "share",
    title: "Sending the results",
    plain:
      "Tap the button at the top right, or say “Send it”. Your colleagues get a picture with the PHM ratio of every pair and the numbers behind it, by message, email or however you like. You choose whether the names are in it.",
  },
  privacy: {
    id: "privacy",
    title: "What leaves this phone",
    plain:
      "Nothing, unless you send a picture yourself. Your speech is turned into text on this phone, and the numbers and names are erased when the app closes. The first time you talk, the phone may download a speech model from Apple.",
  },
}

export const GUIDE_SECTIONS: { title: string; terms: TermId[] }[] = [
  { title: "The answer", terms: ["phm-ratio"] },
  { title: "Using the app", terms: ["voice", "compare", "label", "share", "privacy"] },
  { title: "How the hearts are estimated", terms: ["heart-mass", "ventricles"] },
  { title: "Other size checks", terms: ["weight-ratio", "bmi", "bsa"] },
]
