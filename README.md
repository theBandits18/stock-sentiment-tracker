# Stock News Sentiment Tracker

Full-stack web app that analyzes a stock ticker by combining Yahoo Finance news headlines, VADER sentiment scoring, six months of historical prices, and a Pearson correlation score between daily sentiment and daily price movement.

## Features

- FastAPI backend with a single `GET /analyze/{ticker}` endpoint
- Yahoo Finance integration via `yfinance` with no API keys
- VADER sentiment analysis on each headline
- Daily average sentiment aggregation with pandas
- Pearson correlation using `scipy`
- React + Vite dashboard with a dual-axis Chart.js line chart
- Headline feed with positive, negative, and neutral sentiment badges
- Loading and error states for invalid or unavailable tickers

## Project Structure

```text
backend/
  app/
    main.py
frontend/
  src/
    App.jsx
    main.jsx
    styles.css
  index.html
  package.json
  vite.config.js
requirements.txt
```

## Backend Setup

1. Create and activate a virtual environment:

   ```powershell
   cd backend
   py -3 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

2. Install dependencies:

   ```powershell
   pip install -r requirements.txt
   ```

3. Start the FastAPI server:

   ```powershell
   py -3 -m uvicorn app.main:app --reload
   ```

The backend runs at `http://127.0.0.1:8000`.

For deployment, the backend is pinned to Python `3.12.9` to avoid SciPy build issues on newer default platform runtimes.

## Frontend Setup

1. Open a second terminal and install frontend dependencies:

   ```powershell
   cd frontend
   npm install
   ```

2. Start the Vite development server:

   ```powershell
   npm run dev
   ```

The frontend runs at `http://127.0.0.1:5173` and proxies `/api/*` requests to the FastAPI backend.

If `python` is already available on your machine, you can use it instead of `py -3`.

## Deploy Backend on Render

This repo includes a [render.yaml](./render.yaml) blueprint for the FastAPI backend.

1. Push this repo to GitHub.
2. In Render, create a new Blueprint or Web Service from the repo.
3. If using the included blueprint, Render will create a Python web service with:

   ```text
   Root Directory: backend
   Build Command: pip install -r requirements.txt
   Start Command: uvicorn app.main:app --host 0.0.0.0 --port $PORT
   Health Check Path: /health
   ```

4. Set the `ALLOWED_ORIGINS` environment variable in Render after you know your Vercel URL.
   Example:

   ```text
   https://your-app.vercel.app
   ```

5. Deploy the service and copy the Render backend URL.

If you created the Render service manually instead of from the blueprint, set:

```text
PYTHON_VERSION=3.12.9
```

This matters because newer Render defaults can use Python `3.14.x`, which may cause `scipy` to build from source and fail with missing Fortran compiler errors.

## Deploy Frontend on Vercel

1. Import the same GitHub repo into Vercel.
2. Set the project root directory to `frontend`.
3. Confirm these settings:

   ```text
   Framework Preset: Vite
   Build Command: npm run build
   Output Directory: dist
   ```

4. Add an environment variable in Vercel:

   ```text
   VITE_API_BASE_URL=https://your-render-service.onrender.com
   ```

5. Deploy the frontend.

## Final Production Wiring

After Vercel gives you a production URL:

1. Go back to Render.
2. Set `ALLOWED_ORIGINS` to your Vercel domain.
3. Redeploy the Render backend so CORS allows the frontend.

If you later add a custom domain, update both:

- `VITE_API_BASE_URL` on Vercel if your backend URL changes
- `ALLOWED_ORIGINS` on Render if your frontend URL changes

## API Response Shape

Example response from `GET /analyze/AAPL`:

```json
{
  "ticker": "AAPL",
  "price_data": [
    { "date": "2026-01-02", "close": 241.53 }
  ],
  "daily_sentiment": [
    { "date": "2026-01-02", "sentiment_score": 0.4215 }
  ],
  "news": [
    {
      "title": "Apple supplier sees demand improve",
      "link": "https://example.com/story",
      "publisher": "Example News",
      "published_at": "2026-01-02T14:00:00+00:00",
      "published_date": "2026-01-02",
      "sentiment_score": 0.4215,
      "sentiment_label": "positive"
    }
  ],
  "correlation_score": 0.3178
}
```

## Notes

- Correlation is computed between daily average sentiment and daily percentage change in closing price for dates where both values exist.
- Some tickers may return price data but no recent Yahoo Finance news. In that case, sentiment and correlation may be empty or `null`.
- Invalid or unsupported tickers return a descriptive error from the backend and show an error banner in the UI.
