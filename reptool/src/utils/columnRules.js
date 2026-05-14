export const AH_FIRST_NAME = 'AH First Name'
export const AH_LAST_NAME = 'AH Last Name'
export const AH_ENTITY_NAME = 'AH Entity Name'

// A column is "grayed" when the row is an individual (has first or last name):
// applies to AH Entity Name and all CP-group columns
export function isGrayableCol(colName) {
  return colName === AH_ENTITY_NAME || colName.startsWith('CP ')
}

export function isIndividualRow(data) {
  return String(data[AH_FIRST_NAME] ?? '').trim() !== '' ||
         String(data[AH_LAST_NAME] ?? '').trim() !== ''
}
