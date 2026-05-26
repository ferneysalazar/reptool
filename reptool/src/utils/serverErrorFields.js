// Maps server error messages to grid column header names.
// Each condition mirrors the legacy app's validation logic.
// Returns a Set of column header names (e.g. 'AH First Name') to highlight.
export function getFieldsForServerError(error) {
  const cols = new Set()

  // --- Account Holder: basic data ---

  if (error.includes('Missing first name') || error === 'First name must be between 1 and 50 characters') {
    cols.add('AH First Name')
  }
  if (error.includes('Missing last name') || error === 'Last name must be between 1 and 50 characters') {
    cols.add('AH Last Name')
  }
  if (error.includes('Entity name')) {
    cols.add('AH Entity Name')
  }
  if (error.includes('Need to specify either entity(Entity name) or individual basic data(first name, last name, date of birth)')) {
    cols.add('AH First Name')
    cols.add('AH Last Name')
    cols.add('AH Date of Birth')
  }
  if (error.includes('Missing date of birth') || error.includes('Wrong date of birth date format')) {
    cols.add('AH Date of Birth')
  }
  if (
    error === 'Missing Tax Residence country' ||
    error.includes('Invalid Tax Residence country:') ||
    error.includes('Need to specify a country that belongs to a reportable jurisdiction')
  ) {
    cols.add('AH Tax Residence Country')
  }
  if (error === 'Missing TIN' || error === 'TIN must be between 1 and 30 characters') {
    cols.add('AH TIN')
  }
  if (error === 'Missing TIN country code' || error === 'Invalid TIN country code') {
    cols.add('AH TIN Country Code')
  }
  if (error.includes('Need to specify either a FATCA or CRS status')) {
    cols.add('AH FATCA Status')
    cols.add('AH CRS Status')
  }
  if (error.includes('FATCA status')) {
    cols.add('AH FATCA Status')
  }
  if (error.includes('CRS status')) {
    cols.add('AH CRS Status')
  }

  // --- Account Holder: fix address ---

  if (error.includes('Missing any address type:Free or Fix')) {
    cols.add('AH Building number')
    cols.add('AH Street name')
    cols.add('AH Floor number')
    cols.add('AH Suite number')
    cols.add('AH City')
    cols.add('AH State/province/region')
    cols.add('AH Postal/zip code')
    cols.add('AH Fix Address Country Code')
    cols.add('AH Free Address')
    cols.add('AH Free Address Country Code')
  }
  if (error === 'Missing Address city' || error === 'Address city must be between 1 and 100 characters') {
    cols.add('AH City')
  }
  if (error === 'Missing Address country code' || error === 'Invalid address country code') {
    cols.add('AH Fix Address Country Code')
  }
  if (error === 'Address building number must not be larger than 20 characters') {
    cols.add('AH Building number')
  }
  if (error === 'Address street name must not be larger than 100 characters') {
    cols.add('AH Street name')
  }
  if (error === 'Address floor number must not be larger than 20 characters') {
    cols.add('AH Floor number')
  }
  if (error === 'Address suite number must not be larger than 20 characters') {
    cols.add('AH Suite number')
  }
  if (error === 'Address state must not be larger than 100 characters') {
    cols.add('AH State/province/region')
  }
  if (error === 'Address postal code must not be larger than 20 characters') {
    cols.add('AH Postal/zip code')
  }

  // --- Account Holder: free address ---

  if (error === 'Missing free address') {
    cols.add('AH Free Address')
  }
  if (error === 'Missing free address country code' || error === 'Invalid free address country code') {
    cols.add('AH Free Address Country Code')
  }

  // --- Controlling Person: basic data ---

  if (error.includes('person first name')) {
    cols.add('CP First Name')
  }
  if (error.includes('person last name')) {
    cols.add('CP Last Name')
  }
  if (error.includes('controlling person date of birth date format')) {
    cols.add('CP Date of Birth')
  }
  if (error.includes('Missing controlling person TIN') || error === 'Controlling person TIN must be between 1 and 30 characters') {
    cols.add('CP TIN')
  }
  if (error.includes('Missing country code for controlling person TIN') || error === 'Invalid country code for controlling person TIN') {
    cols.add('CP TIN Country Code')
  }
  if (error.includes('Invalid type for controlling person') || error === 'Missing type for controlling person') {
    cols.add('CP Person Type')
  }
  if (
    error.includes('Missing controlling person Tax Residence country') ||
    error.includes('Invalid Tax Residence country for controlling person:') ||
    error.includes("You must include 'US' in the tax residence countries of the controlling person, as the entity's status is") ||
    error.includes('You must specify a country that belongs to a reportable jurisdiction for the controlling person, as the')
  ) {
    cols.add('CP Tax residences')
  }

  // --- Controlling Person: fix address ---

  if (error.includes('Missing any address type for controlling person:Free or Fix')) {
    cols.add('CP Building number')
    cols.add('CP Street name')
    cols.add('CP Floor Number')
    cols.add('CP Suite number')
    cols.add('CP City')
    cols.add('CP State/province/region')
    cols.add('CP Zip/Postal code')
    cols.add('CP Fix Address Country Code')
    cols.add('CP Free address')
    cols.add('CP Free Address Country Code')
  }
  if (error.includes('Missing Address city for') || error === 'Address city for controlling persons must be between 1 and 100 characters') {
    cols.add('CP City')
  }
  if (error.includes('Address country code for')) {
    cols.add('CP Fix Address Country Code')
  }
  if (error === 'Address building number for controlling person must not be larger than 20 characters') {
    cols.add('CP Building number')
  }
  if (error === 'Address street name for controlling person must not be larger than 100 characters') {
    cols.add('CP Street name')
  }
  if (error === 'Address floor number for controlling person must not be larger than 20 characters') {
    cols.add('CP Floor Number')
  }
  if (error === 'Address suite number for controlling person must not be larger than 20 characters') {
    cols.add('CP Suite number')
  }
  if (error === 'Address state for controlling person must not be larger than 100 characters') {
    cols.add('CP State/province/region')
  }
  if (error === 'Address postal code for controlling person must not be larger than 20 characters') {
    cols.add('CP Zip/Postal code')
  }

  // --- Controlling Person: free address ---

  if (error.includes('Missing free address for')) {
    cols.add('CP Free address')
  }
  if (error.includes('free address country code for')) {
    cols.add('CP Free Address Country Code')
  }

  // --- Account data ---

  if (error === 'Missing account number' || error === 'Account Number must be between 1 and 40 characters') {
    cols.add('Account Number')
  }
  if (error.includes('currency code')) {
    cols.add('Account Currency Code')
  }
  if (error.includes('account balance') || error.includes('Only allowed 2 decimal digits in account balance')) {
    cols.add('Account Balance')
  }
  if (error.includes('balance date')) {
    cols.add('Account Balance Date')
  }
  if (error.includes('account type')) {
    cols.add('Account Type')
  }
  if (error.includes('account number type')) {
    cols.add('Account Number Type')
  }
  if (error.includes('opening date') || error.includes('Wrong opening date format')) {
    cols.add('Opening Date')
  }
  if (error.includes('Wrong closing date format')) {
    cols.add('Closing Date')
  }
  if (error === 'Missing interest' || error.includes('Only allowed 2 decimal digits in interests')) {
    cols.add('Interests Amount')
  }
  if (error.includes('interest date') || error.includes('Wrong interest date format')) {
    cols.add('Interests Date')
  }
  if (error === 'Missing gross proceeds' || error.includes('Only allowed 2 decimal digits in gross proceeds')) {
    cols.add('Gross Proceeds Amount')
  }
  if (error.includes('proceeds date') || error.includes('Wrong gross proceeds date format')) {
    cols.add('Gross Proceeds Date')
  }
  if (error === 'Missing dividends' || error.includes('Only allowed 2 decimal digits in dividends')) {
    cols.add('Dividends Amount')
  }
  if (error.includes('dividends date') || error.includes('Wrong dividends date format')) {
    cols.add('Dividends Date')
  }
  if (error === 'Missing balance others' || error.includes('Only allowed 2 decimal digits in balance others')) {
    cols.add('Others Amount')
  }
  if (error.includes('balance others date') || error.includes('Wrong others date format')) {
    cols.add('Others Date')
  }
  if (error.includes('The balance as of date should be one day before account closing date')) {
    cols.add('Account Balance Date')
    cols.add('Closing Date')
  }

  return cols
}
