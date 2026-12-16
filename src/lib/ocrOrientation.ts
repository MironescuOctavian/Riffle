// Which way up a scanned page is. The recogniser reads level text only, so a
// page that reads badly is turned and tried again.

/** Degrees clockwise the picture was turned before reading. */
export type Turn = 0 | 90 | 180 | 270

export type Reading<Word> = {
  words: Word[]
  /** How sure the recogniser is, from 0 to 100. */
  confidence: number
}

// A page read this surely is the right way up.
const CLEAR = 75

// How much was read with some certainty. Garbage from a sideways page scores
// low however much of it there is.
const worth = (reading: Reading<{ text: string }>) =>
  reading.words.reduce((sum, word) => sum + word.text.length, 0) * (reading.confidence / 100) ** 4

/** Reads upright first, and only turns the page if that did not go well. */
export async function bestReading<Word extends { text: string }>(
  read: (turn: Turn) => Promise<Reading<Word>>,
): Promise<{ turn: Turn; words: Word[] }> {
  let best = { turn: 0 as Turn, ...(await read(0)) }
  if (best.confidence < CLEAR) {
    for (const turn of [90, 270, 180] as const) {
      const reading = await read(turn)
      if (worth(reading) > worth(best)) best = { turn, ...reading }
      if (best.confidence >= CLEAR) break
    }
  }
  return { turn: best.turn, words: best.words }
}
