/**
 * Service to query OpenWeather API for current conditions
 */

/**
 * Fetch weather data for coordinates.
 * Falls back to fair weather mock data if API key is not set or request fails.
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @param {string} apiKey - OpenWeather API Key
 */
export async function fetchCurrentWeather(lat, lon, apiKey) {
  if (!apiKey) {
    console.warn('OpenWeather API Key not configured. Using fallback weather.');
    return getFallbackWeather();
  }

  const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Weather API returned status: ${response.status}`);
    }
    const data = await response.json();

    const conditionId = data.weather[0]?.id || 800;
    // OpenWeather condition codes: 2xx (thunderstorm), 3xx (drizzle), 5xx (rain) are rain
    const isRaining = conditionId >= 200 && conditionId < 600;

    return {
      temp: Math.round(data.main?.temp || 25),
      condition: data.weather[0]?.main || 'Clear',
      description: data.weather[0]?.description || 'clear sky',
      icon: data.weather[0]?.icon || '01d',
      isRaining
    };
  } catch (error) {
    console.error('Weather service query failed, using fallback:', error);
    return getFallbackWeather();
  }
}

/**
 * Returns comfortable mock weather
 */
function getFallbackWeather() {
  return {
    temp: 26,
    condition: 'Clear',
    description: 'fair weather (simulated)',
    icon: '01d',
    isRaining: false
  };
}
