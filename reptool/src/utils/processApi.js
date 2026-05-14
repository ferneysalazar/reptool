export const BASE_URL = 'http://localhost:8765'
export const VALIDATE_URL = `${BASE_URL}/fire/dataForm/validateAndProcess`
export const POLL_INTERVAL_MS = 3000

// Maps column index (0-based, matching fatcaCrsModuleColumns order) to API payload field name
export const COL_TO_API = [
  'firstName', 'lastName', 'entityName', 'dateBirth',
  'taxResidenceCountry', 'countryIdTIN', 'countryCode',
  'status', 'crsStatus',
  'fixAddressBuilding', 'fixAddressStreetName', 'fixAddressFloor', 'fixAddressSuite',
  'fixAddressCity', 'fixAddressState', 'fixAddressPostal', 'fixAddressCountryCode',
  'freeAddress', 'freeAddressCountryCode',
  'entityControllingPersonFirstName', 'entityControllingPersonLastName',
  'entityControllingPersonDateBirth', 'entityControllingPersonCountryIdTIN',
  'entityControllingPersonCountryCode', 'entityControllingPersonType',
  'entityControllingPersonTaxResidence',
  'entityControllingPersonFixAddressBuilding', 'entityControllingPersonFixAddressStreetName',
  'entityControllingPersonFixAddressFloor', 'entityControllingPersonFixAddressSuite',
  'entityControllingPersonFixAddressCity', 'entityControllingPersonFixAddressState',
  'entityControllingPersonFixAddressPostal', 'entityControllingPersonFixAddressCountryCode',
  'entityControllingPersonFreeAddress', 'entityControllingPersonFreeAddressCountryCode',
  'accountNumber', 'currencyCode', 'accountBalance', 'balanceAsOfDate',
  'accountType', 'accountNumberType', 'openingDate', 'closingDate',
  'balanceInterest', 'balanceInterestDate',
  'balanceGrossProceeds', 'balanceGrossProceedsDate',
  'balanceDividends', 'balanceDividendsDate',
  'balanceOthers', 'balanceOthersDate',
]

export function buildPayload(rows, headers, module, institutionUkId, reportingYear, onlyValidate) {
  const listDataForm = rows.map(row => {
    const item = {
      info: '', numberRow: row.recordId, uniqueKeyId: '',
      entityControllingPersonUniqueKeyId: '', entityControllingPersonAddressType: '',
      accountUniqueKeyId: '', fails: {},
    }
    headers.forEach((headerName, idx) => {
      const apiField = COL_TO_API[idx]
      if (apiField) item[apiField] = row[headerName] ?? ''
    })
    return item
  })
  return {
    listDataForm,
    isDeleteAll: true,
    isFatcaModule: module === 'fatca',
    institutionUkId,
    reportingYear: Number(reportingYear),
    onlyValidate,
  }
}
