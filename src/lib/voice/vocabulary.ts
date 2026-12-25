/** Word lists for understanding a spoken case. */

const set = (...lists: string[]) => new Set(lists.flatMap((list) => list.trim().split(/\s+/)))

export const MALE_WORDS = set("male males mail man men gentleman gentlemen guy boy")
export const FEMALE_WORDS = set("female females woman women lady girl gal")
export const HE_WORDS = set("he him his")
export const SHE_WORDS = set("she her hers")

export const HEIGHT_CUES = set("height tall stands")
export const WEIGHT_CUES = set("weight weigh weighs weighing weighed wt")
export const AGE_CUES = set("age aged")

/** Words that may stand between a cue and its number: "weight is about 80". */
export const FILLERS = set(
  "is 's was be of about around approximately roughly at in now currently to like maybe probably just",
  "should would um uh a : ="
)

/** "Um, it's John": what may come before a name that is the whole answer. */
export const BEFORE_A_NAME = set("um uh er so ok okay well and then next it this that is 's the")

export const LINKING_WORDS = set("is 's was are has have weighs weigh stands who whose")
export const JOINING_WORDS = set("and then also plus")
export const SENTENCE_ENDS = set(". ? ! ;")

export const DETERMINERS = set("a an another the this that these those my our his her their")
export const FRESH_WORDS = set("another next new additional extra different more following")

/** Up to one more than there is room for, so that a fifth can be turned away. */
export const ORDINALS = new Map([
  ["first", 0],
  ["1st", 0],
  ["second", 1],
  ["2nd", 1],
  ["third", 2],
  ["3rd", 2],
  ["fourth", 3],
  ["4th", 3],
  ["fifth", 4],
  ["5th", 4],
])

/** "Donor B", including how speech-to-text spells a lone letter. */
export const LETTERS = new Map([
  ["a", 0],
  ["b", 1],
  ["be", 1],
  ["bee", 1],
  ["c", 2],
  ["see", 2],
  ["sea", 2],
  ["d", 3],
  ["dee", 3],
  ["e", 4],
])

/** "Donor two is 30" can arrive as "donor to is 30". */
export const SOUNDS_LIKE = new Map([
  ["won", 0],
  ["to", 1],
  ["too", 1],
  ["for", 3],
])

/** Words that describe a donor or recipient without being anyone's name. */
export const DESCRIBING_WORDS = set(
  "possible potential prospective available likely heart organ cardiac transplant local remote",
  "distant good great nice young old older younger big small tall short large same only single",
  "current primary backup alternate deceased dead brain living matching matched actual intended",
  "waiting listed sick critical stable black white hispanic asian caucasian african american",
  "latino latina adult pediatric other last final top exact particular dcd dbd"
)

/** A number right after one of these is not an age, height or weight. */
export const NOT_OURS_BEFORE = set(
  "status ef lvef fraction bmi bsa type pvr pra score meld sodium potassium creatinine lactate",
  "bilirubin hemoglobin platelets pressure rate room bed day sequence rank unos lvedd lvedp index",
  "gfr inr output mean map fio2 vf"
)

/** A number right before one of these is not an age, height or weight either. */
export const NOT_OURS_AFTER = set(
  "% percent mile miles hour hours minute minutes mins min second seconds day days week weeks",
  "month months mg mcg ml unit units liter liters beats bpm mmhg watts drip drips pressor pressors",
  "time times gram grams degrees ago am pm"
)

export const FIX_PHRASES = [
  "i mean",
  "i meant",
  "make that",
  "make it",
  "scratch that",
  "strike that",
  "should be",
  "no",
  "nope",
  "sorry",
  "actually",
  "correction",
  "wait",
  "rather",
  "change",
  "instead",
]

/** Capitalized often enough at the start of a sentence, or a term, but never a name. */
export const NOT_NAMES = set(
  // Little words
  "a an and another any anybody anyone are as at be both but by can could did do does each either",
  "every everybody everyone everything few for from get give go got had has have he her here hers him",
  "his how i if in into is it its just last let like many me more most much my need next no nobody",
  "none nope nor not nothing now of off oh ok okay old on once one only onto or other our out over",
  "per please plus same say she should so some somebody someone something still such than thank thanks",
  "that the their them then there these they thing this those three to too total two um uh under until",
  "up us use very was we well were what when where which while who whose why with would yeah yep yes",
  "yet you your zero four five six seven eight nine ten all alright also actually about after again",
  "against almost already always around away back because been before being below between compare compared",
  "copy correct correction down during else end enough even exactly finally first second third fourth",
  "fifth five following good great hello hey hi hold however listen look looks make maybe mean meant new",
  "number obviously perhaps possibly probably read ready right see show sorry start stop sure take tell",
  "that's think through today tomorrow tonight try versus vs wait want whatever yesterday donorman siri",
  // Said to someone in the room, or to DonorMan
  "absolutely awesome bye cancel cool definitely done excuse fine goodbye gotcha help hm hmm huh mhm mm",
  "nah nevermind pause perfect repeat skip test testing undo understood wow",
  // Our own subject
  "age aged body boy candidate candidates case cm centimeters data donor donors doner donner fellow female",
  "feet foot gender gentleman girl guy guys heart height hearts inches info information kg kilo kilos",
  "kilograms lady lb lbs male man match meters men name names patient patients people person phm pounds",
  "ratio recipient recipients sex size tall transplant weighs weighing weight woman women year years",
  // Clinical and hospital words
  "abo acute anterior aortic bed blood bmi brain bsa cardiac cardiogenic cardiomyopathy cause cdc",
  "center centrimag chronic cmv coronary creatinine dcd dbd diabetic diagnosis dilated doctor echo ecmo",
  "ef ejection emergency ethnicity floor fraction gfr head heartmate heartware history hospital hypertension",
  "icu impella inotrope inotropes ischemic iv kidney left liver lung lvad lvef medical medicine milrinone",
  "myocarditis negative normal nurse o2 offer offers opo organ organs overdose pa patient's positive",
  "pressure procurement race restrictive right room rv shock status stroke surgeon surgery team temporary",
  "trauma troponin type unos ventilator ventricle ventricular distance travel time flight ischemia",
  // Groups, days and months
  "african american asian black caucasian cuban haitian hispanic jamaican latina latino native white",
  "monday tuesday wednesday thursday friday saturday sunday january february march july september",
  "october november december christmas"
)

/** Real names that are also everyday words, so they need stronger evidence. */
export const NAMES_TOO = set(
  "will mark may april june august grace hope faith young king long small little short art rich pat",
  "sue rose dawn summer miles sunny frank drew chase ray jean major price love joy bishop hunter mason"
)

export const TITLES = set("mr mrs ms miss dr baby")
