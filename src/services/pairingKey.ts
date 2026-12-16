import { api, hosted } from './api'
export const pairingKey =
  api === 'https://nibloft-api-production.up.railway.app'
    ? 'nibloft.preview.v1'
    : hosted
      ? 'nibloft.preview.custom.v1'
      : 'nibloft.preview.local.v1'
