/** The AI's first patch, as printed in the walkthrough. It drops the comma, decimal or not. */
export const dropComma = (text: string) => Number(text.replace(',', ''))

/** The second patch: it asks which character the customer's country uses for decimals. */
export const readForPlace = (text: string, place: string) => {
  const dot = (1.1).toLocaleString(place)[1]
  return Number(
    text
      .split(dot)
      .map((part) => part.replace(/\D/g, ''))
      .join('.'),
  )
}

export const euro = (amount: number) => `€${amount.toFixed(2)}`
