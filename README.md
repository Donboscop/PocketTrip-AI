# PocketTrip AI

PocketTrip AI is a web-based spontaneous travel itinerary planner designed to craft instant, customized travel plans powered by AI and real-time mapping.

## Overview
Built with React and Vite, PocketTrip AI leverages Google Gemini AI to generate rich local narratives, OpenWeather API for real-time weather forecasts, and Leaflet with OSRM for interactive routing. It features multi-language support, custom budget controls, companion AI chat, and direct PowerPoint (.pptx) itinerary exports.

## Features
- **AI-Powered Itineraries**: Instant day-by-day itineraries generated using Google Gemini.
- **Interactive Routing & Maps**: Built using Leaflet and OSRM for dynamic route visualization.
- **Live Weather Data**: Integrated OpenWeather API for up-to-date trip planning.
- **Companion AI Chat**: Contextual travel assistant to refine plans on the go.
- **Custom Budgeting & Multi-Language**: Tailor trips according to budget constraints and preferred languages.
- **Presentation Export**: Export complete travel itineraries directly to PPTX presentations.

## Tech Stack
- **Frontend**: React, Vite, Tailwind CSS
- **APIs & Services**: Google Gemini AI API, OpenWeather API, Leaflet.js, OSRM
- **Exports**: pptxgenjs

## Getting Started

### Prerequisites
- Node.js (v18+)
- npm or yarn

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/Donboscop/PocketTrip-AI.git
   cd PocketTrip-AI
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set up environment variables:
   ```env
   VITE_GEMINI_API_KEY=your_gemini_api_key
   VITE_OPENWEATHER_API_KEY=your_openweather_api_key
   ```
4. Start development server:
   ```bash
   npm run dev
   ```

## Live Demo
Check out the live deployment: [pocket-trip-ai.vercel.app](https://pocket-trip-ai.vercel.app)

## License
MIT License
