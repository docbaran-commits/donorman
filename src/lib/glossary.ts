/** Plain-language meaning of everything on the calculator, plus its formula. */

export type TermId =
  | "phm-ratio"
  | "heart-mass"
  | "ventricles"
  | "weight-ratio"
  | "bmi"
  | "bsa"
  | "compare"
  | "label"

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
  compare: {
    id: "compare",
    title: "Comparing donors or recipients",
    plain:
      "Tap “+ Compare” to add up to three donors and three recipients, then tap A, B or C to switch. The PHM ratio always compares the two you have showing.",
  },
  label: {
    id: "label",
    title: "Label",
    plain:
      "An optional note for your own use. It is erased when the app closes. If you share a result, the label is visible in the picture.",
  },
}

export const GUIDE_SECTIONS: { title: string; terms: TermId[] }[] = [
  { title: "The answer", terms: ["phm-ratio"] },
  { title: "How the hearts are estimated", terms: ["heart-mass", "ventricles"] },
  { title: "Other size checks", terms: ["weight-ratio", "bmi", "bsa"] },
  { title: "Using the app", terms: ["compare", "label"] },
]
