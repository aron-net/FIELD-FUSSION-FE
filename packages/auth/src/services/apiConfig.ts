const configuredApiBaseUrl = process.env.FARM_API_BASE_URL?.trim();

export const API_BASE_URL = (
  configuredApiBaseUrl || 'https://field-fussion-be.onrender.com/api'
).replace(/\/+$/, '');
