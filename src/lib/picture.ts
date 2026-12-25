/**
 * The picture that colleagues get: the PHM ratio of every donor with every
 * recipient, and the numbers behind them. It is drawn on its own canvas, always
 * in daylight colors, so it looks the same from every phone and in every app.
 */
import {
  FIELDS,
  ROLES,
  SLOT_LETTERS,
  allPairs,
  echoValue,
  matchPeople,
  rolesInOrder,
  titleOf,
  usedSlots,
  valueText,
  type Board,
  type Role,
} from "@/lib/board"
import {
  PHM_OVERSIZE_RATIO,
  PHM_UNDERSIZE_RATIO,
  formatGrams,
  predictedHeartMass,
  type MatchResult,
} from "@/lib/phm"
import { describeDifference, ratioText, verdictFor, type Verdict } from "@/lib/verdict"

const WIDTH = 390
const LEFT = 16
const RIGHT = WIDTH - LEFT
/** Pixels per unit: sharp when colleagues zoom in, and still a small file. */
const SCALE = 3
/** How far text may shrink to fit, before it is cut short. */
const SMALLEST = 0.78

const PAPER = "#f3efe6"
const CARD = "#fffdf9"
const INK = "#1c1917"
const MUTED = "#5c554d"
const CAUTION = { color: "#cf1616", fill: "#ffefed" }
const TONES: Record<Verdict["tone"], { color: string; fill: string }> = {
  good: { color: "#047857", fill: "#e0f3e9" },
  caution: CAUTION,
  severe: CAUTION,
}
const ROLE_COLORS: Record<Role, string> = { recipient: "#0f766e", donor: "#be123c" }
const ROLE_NAMES: Record<Role, string> = { recipient: "Recipient", donor: "Donor" }

type NameOf = (role: Role, slot: number) => string

export async function drawPicture(board: Board, withNames: boolean): Promise<Blob> {
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d")
  if (!context) throw new Error("The picture could not be drawn")
  const pen = new Pen(context, await loadFonts())
  const nameOf: NameOf = (role, slot) =>
    withNames ? titleOf(board, role, slot) : titleWithoutName(board, role, slot)

  // The first round only finds out how tall the picture gets.
  const height = Math.ceil(layOut(pen, board, nameOf))
  canvas.width = WIDTH * SCALE
  canvas.height = height * SCALE
  context.scale(SCALE, SCALE)
  context.fillStyle = PAPER
  context.fillRect(0, 0, WIDTH, height)
  layOut(pen, board, nameOf)

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The picture came out empty"))),
      "image/png"
    )
  )
}

export const hasNames = (board: Board) =>
  ROLES.some((role) => board[role].slots.some(({ label }) => label.trim() !== ""))

function titleWithoutName(board: Board, role: Role, slot: number) {
  const several = usedSlots(board, role).length > 1
  return several ? `${ROLE_NAMES[role]} ${SLOT_LETTERS[slot]}` : ROLE_NAMES[role]
}

/* ── The parts, from top to bottom. Each one returns where it ends. ──────── */

function layOut(pen: Pen, board: Board, nameOf: NameOf): number {
  pen.write("DonorMan", LEFT, 26, { font: "heading", size: 22, weight: 700, align: "left" })
  pen.write(timeStamp(), RIGHT, 27, { size: 12, weight: 600, color: MUTED, align: "right" })

  const [pair] = allPairs(board)
  const alone = ROLES.every((role) => usedSlots(board, role).length === 1)
  const results =
    alone && pair ? drawOnePair(pen, pair.match, 48) : drawTable(pen, board, nameOf, 48)
  const people = drawPeople(pen, board, nameOf, results + 14)
  return drawNotes(pen, board, people + 10)
}

function drawOnePair(pen: Pen, { phmRatio, phmPercentDifference }: MatchResult, top: number): number {
  const height = 92
  const middle = top + height / 2
  const { tone, title } = verdictFor(phmRatio)
  const { color, fill } = TONES[tone]
  const room = 206
  pen.box(LEFT, top, RIGHT - LEFT, height, 18, fill)
  pen.stack(
    [
      { text: "PHM ratio", size: 13, weight: 600, color: MUTED },
      { text: ratioText(phmRatio), size: 48, weight: 700 },
    ],
    LEFT + 74,
    middle
  )
  pen.stack(
    [
      { text: title, size: 21, weight: 700, color, room },
      { text: describeDifference(phmPercentDifference), size: 14, weight: 500, room },
    ],
    LEFT + 246,
    middle
  )
  return top + height
}

function drawTable(pen: Pen, board: Board, nameOf: NameOf, top: number): number {
  const donors = usedSlots(board, "donor")
  const recipients = usedSlots(board, "recipient")
  const gap = 5
  const left = LEFT + 88
  const width = (RIGHT - left + gap) / recipients.length - gap
  const middleOf = (column: number) => left + column * (width + gap) + width / 2

  pen.write("PHM ratio", LEFT, top + 8, { size: 15, weight: 700, align: "left" })
  pen.write("Recipients across, donors down", RIGHT, top + 8, {
    size: 12,
    weight: 600,
    color: MUTED,
    align: "right",
  })

  const heads = recipients.map((slot) =>
    pen.wrap(nameOf("recipient", slot), {
      size: 15,
      weight: 700,
      color: ROLE_COLORS.recipient,
      room: width,
    })
  )
  const headHeight = Math.max(...heads.map((lines) => lines.length)) * 18 + 8
  const headMiddle = top + 20 + headHeight / 2
  heads.forEach((lines, column) => pen.stack(lines, middleOf(column), headMiddle))

  const height = 54
  const rowsTop = top + 20 + headHeight
  donors.forEach((donor, row) => {
    const y = rowsTop + row * (height + gap)
    const middle = y + height / 2
    const name = pen.wrap(nameOf("donor", donor), {
      size: 15,
      weight: 700,
      color: ROLE_COLORS.donor,
      room: left - LEFT - 8,
      align: "left",
    })
    pen.stack(name, LEFT, middle)
    recipients.forEach((recipient, column) => {
      const match = matchPeople(board.recipient.slots[recipient], board.donor.slots[donor])
      const verdict = match && verdictFor(match.phmRatio)
      const { color, fill } = verdict ? TONES[verdict.tone] : { color: MUTED, fill: CARD }
      const word = verdict ? verdict.title.replace("Acceptable size", "Acceptable") : "Not complete"
      const room = width - 6
      const x = middleOf(column)
      pen.box(x - width / 2, y, width, height, 11, fill)
      pen.stack(
        [
          { text: match ? ratioText(match.phmRatio) : "–", size: 21, weight: 700, color, room },
          ...pen.wrap(word, { size: 12, weight: 600, color, room }),
        ],
        x,
        middle
      )
    })
  })
  return rowsTop + donors.length * (height + gap) - gap
}

/** The middle of each column: sex, age, height, weight and predicted heart mass. */
const COLUMNS = [138, 186, 238, 297, 348]

function drawPeople(pen: Pen, board: Board, nameOf: NameOf, top: number): number {
  const headings = [...FIELDS.map((field) => field[0].toUpperCase() + field.slice(1)), "PHM"]
  headings.forEach((text, column) =>
    pen.write(text, COLUMNS[column], top + 7, { size: 12, weight: 600, color: MUTED })
  )
  let y = top + 17
  for (const role of rolesInOrder(board)) {
    for (const slot of usedSlots(board, role)) {
      const name = nameOf(role, slot)
      const lines = pen.wrap(name, {
        size: 14,
        weight: 700,
        color: ROLE_COLORS[role],
        room: 84,
        align: "left",
      })
      if (!name.toLowerCase().includes(role)) {
        lines.push({ text: ROLE_NAMES[role], size: 11, weight: 600, color: MUTED, align: "left" })
      }
      const height = lines.length > 2 ? 56 : 42
      const middle = y + height / 2
      pen.box(LEFT, y, RIGHT - LEFT, height, 11, CARD)
      pen.stack(lines, LEFT + 10, middle)

      const person = board[role].slots[slot]
      FIELDS.forEach((field, column) => {
        const values: Line[] = [
          { text: valueText(person, field) ?? "–", size: 14, weight: 700, room: 60 },
        ]
        const echo = echoValue(person, field)
        if (echo) values.push({ text: echo, size: 11, weight: 600, color: MUTED })
        pen.stack(values, COLUMNS[column], middle)
      })
      pen.write(heartMassOf(board, role, slot), COLUMNS[4], middle, {
        size: 14,
        weight: 700,
        room: 46,
      })
      y += height + 5
    }
  }
  return y - 5
}

function heartMassOf(board: Board, role: Role, slot: number) {
  const { sex, ageYears, heightM, weightKg } = board[role].slots[slot]
  if (sex === null || ageYears === null || heightM === null || weightKg === null) return "–"
  return formatGrams(predictedHeartMass({ sex, ageYears, heightM, weightKg }).predictedHeartMassG)
}

function drawNotes(pen: Pen, board: Board, top: number): number {
  const range = `${PHM_UNDERSIZE_RATIO.toFixed(2)} to ${PHM_OVERSIZE_RATIO.toFixed(2)}`
  const pediatric = usedSlots(board, "recipient").some(
    (slot) => (board.recipient.slots[slot].ageYears ?? 99) < 18
  )
  let y = top
  if (pediatric) {
    pen.write("Caution: not validated for pediatric recipients.", LEFT, y + 8, {
      size: 12,
      weight: 700,
      color: CAUTION.color,
      align: "left",
    })
    y += 17
  }
  for (const text of [
    "PHM = predicted heart mass. The ratio is donor ÷ recipient.",
    `Acceptable size: ${range}. A calculation aid, not medical advice.`,
  ]) {
    pen.write(text, LEFT, y + 8, { size: 11, weight: 500, color: MUTED, align: "left" })
    y += 15
  }
  return y + 14
}

const timeStamp = () =>
  new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })

/* ── Drawing ─────────────────────────────────────────────────────────────── */

type Fonts = { sans: string; heading: string }

type Style = {
  size: number
  weight: number
  color?: string
  align?: "left" | "center" | "right"
  font?: keyof Fonts
  /** The widest it may get. Longer text gets a little smaller, and is then cut short. */
  room?: number
  /** The smallest size it may get. */
  least?: number
}

type Line = Style & { text: string }

async function loadFonts(): Promise<Fonts> {
  const styles = getComputedStyle(document.documentElement)
  const familyOf = (name: string) => styles.getPropertyValue(name).trim() || "system-ui"
  const fonts = {
    sans: `${familyOf("--font-sans")}, system-ui, sans-serif`,
    heading: `${familyOf("--font-heading")}, Georgia, serif`,
  }
  await Promise.all([
    ...[500, 600, 700].map((weight) => document.fonts.load(`${weight} 16px ${fonts.sans}`)),
    document.fonts.load(`700 16px ${fonts.heading}`),
  ]).catch(() => {})
  return fonts
}

class Pen {
  private context: CanvasRenderingContext2D
  private fonts: Fonts

  constructor(context: CanvasRenderingContext2D, fonts: Fonts) {
    this.context = context
    this.fonts = fonts
  }

  box(x: number, y: number, width: number, height: number, radius: number, fill: string) {
    const { context } = this
    context.fillStyle = fill
    context.beginPath()
    context.moveTo(x + radius, y)
    context.arcTo(x + width, y, x + width, y + height, radius)
    context.arcTo(x + width, y + height, x, y + height, radius)
    context.arcTo(x, y + height, x, y, radius)
    context.arcTo(x, y, x + width, y, radius)
    context.fill()
  }

  /** One line of text. `middle` is halfway up its capital letters. */
  write(text: string, x: number, middle: number, style: Style) {
    const { context } = this
    const { size, color = INK, align = "center", room = Infinity, least = size * SMALLEST } = style
    const width = this.measure(text, style)
    const points = width > room ? Math.max(least, (size * room) / width) : size
    this.measure(text, { ...style, size: points })
    context.fillStyle = color
    context.textAlign = align
    context.fillText(this.cut(text, room), x, middle + points * 0.35)
  }

  /** Lines of text under each other, centered around `middle`. */
  stack(lines: Line[], x: number, middle: number) {
    const heightOf = ({ size }: Line) => size * 1.2
    let y = middle - lines.reduce((sum, line) => sum + heightOf(line), 0) / 2
    for (const line of lines) {
      this.write(line.text, x, y + heightOf(line) / 2, line)
      y += heightOf(line)
    }
  }

  /** On one line if it fits, or else on two of about the same length. */
  wrap(text: string, style: Style): Line[] {
    const { room = Infinity } = style
    const words = text.split(/\s+/)
    if (words.length < 2 || this.measure(text, style) <= room) return [{ ...style, text }]
    const splits = words
      .slice(1)
      .map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])
    const widest = (lines: string[]) => Math.max(...lines.map((line) => this.measure(line, style)))
    const even = splits.reduce((a, b) => (widest(b) < widest(a) ? b : a))
    const shrink = Math.min(1, room / widest(even))
    const least = style.size * SMALLEST
    const size = Math.max(least, style.size * shrink)
    const linesOf = (lines: string[]) => lines.map((line) => ({ ...style, size, least, text: line }))
    if (shrink >= SMALLEST) return linesOf(even)
    // Too long even then: a full first line, and the beginning of the rest.
    const full = splits.filter(([first]) => this.measure(first, { ...style, size }) <= room)
    return linesOf(full.length > 0 ? full[full.length - 1] : even)
  }

  private measure(text: string, { size, weight, font = "sans" }: Style) {
    this.context.font = `${weight} ${size}px ${this.fonts[font]}`
    return this.context.measureText(text).width
  }

  private cut(text: string, room: number) {
    const { context } = this
    if (context.measureText(text).width <= room + 0.5) return text
    let end = text.length - 1
    while (end > 1 && context.measureText(`${text.slice(0, end).trimEnd()}…`).width > room) end -= 1
    return `${text.slice(0, end).trimEnd()}…`
  }
}
