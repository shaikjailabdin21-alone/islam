export function extractCatalogList(response, listKey, invalidMessage = 'The Quran catalog response was invalid.') {
  let payload = response?.data;

  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (/^<!doctype|^<html/i.test(trimmed)) {
      throw new Error('Received HTML instead of API JSON. Check VITE_API_URL and backend routing.');
    }
    try {
      payload = JSON.parse(trimmed);
    } catch {
      throw new Error(invalidMessage);
    }
  }

  if (payload && typeof payload === 'object' && payload.success === false) {
    throw new Error(payload.message || invalidMessage);
  }

  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (listKey && Array.isArray(payload?.data?.[listKey])) return payload.data[listKey];
  if (listKey && Array.isArray(payload?.[listKey])) return payload[listKey];

  throw new Error(invalidMessage);
}

export function formatApiError(error, fallbackMessage) {
  const serverMessage = error?.response?.data?.message;
  if (serverMessage) return serverMessage;
  if (error?.code === 'ECONNABORTED') {
    return 'Request timed out while connecting to the QuranVerse API. Please try again.';
  }
  if (error?.code === 'ERR_NETWORK') {
    return `${fallbackMessage} Check the API connection or CORS settings.`;
  }
  return error?.message || fallbackMessage;
}
