from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any

import pandas as pd
import yfinance as yf
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from scipy.stats import pearsonr
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer


def _get_allowed_origins() -> list[str]:
    configured_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
    if configured_origins:
        return [origin.strip() for origin in configured_origins.split(",") if origin.strip()]

    return ["http://localhost:5173", "http://127.0.0.1:5173"]


app = FastAPI(title="Stock News Sentiment Tracker")

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_allowed_origins(),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

sentiment_analyzer = SentimentIntensityAnalyzer()


def _normalize_publish_time(raw_timestamp: Any) -> datetime | None:
    if raw_timestamp is None:
        return None

    try:
        return datetime.fromtimestamp(int(raw_timestamp), tz=timezone.utc)
    except (TypeError, ValueError, OSError):
        return None


def _normalize_publish_date(raw_value: Any) -> datetime | None:
    if raw_value is None:
        return None

    if isinstance(raw_value, datetime):
        if raw_value.tzinfo is None:
            return raw_value.replace(tzinfo=timezone.utc)
        return raw_value.astimezone(timezone.utc)

    parsed = pd.to_datetime(raw_value, utc=True, errors="coerce")
    if pd.isna(parsed):
        return None

    return parsed.to_pydatetime()


def _label_sentiment(score: float) -> str:
    if score > 0.05:
        return "positive"
    if score < -0.05:
        return "negative"
    return "neutral"


def _extract_news_fields(item: dict[str, Any]) -> tuple[str, str | None, str | None, datetime | None]:
    content = item.get("content") or {}

    title = (item.get("title") or content.get("title") or "").strip()
    link = item.get("link")
    if not link:
        canonical = content.get("canonicalUrl") or {}
        link = canonical.get("url")

    publisher = item.get("publisher")
    if not publisher:
        provider = content.get("provider") or {}
        publisher = provider.get("displayName")

    published_at = _normalize_publish_time(item.get("providerPublishTime"))
    if published_at is None:
        published_at = _normalize_publish_date(content.get("pubDate"))

    return title, link, publisher, published_at


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "Stock News Sentiment Tracker API"}


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/analyze/{ticker}")
def analyze_ticker(ticker: str) -> dict[str, Any]:
    symbol = ticker.strip().upper()
    if not symbol:
        raise HTTPException(status_code=400, detail="Ticker symbol is required.")

    stock = yf.Ticker(symbol)

    try:
        price_history = stock.history(period="6mo", interval="1d", auto_adjust=False)
    except Exception as exc:  # pragma: no cover - network/provider failures
        raise HTTPException(
            status_code=502,
            detail=f"Unable to fetch price history for {symbol}.",
        ) from exc

    if price_history.empty:
        raise HTTPException(status_code=404, detail=f"No price data found for {symbol}.")

    price_frame = price_history.reset_index()[["Date", "Close"]].copy()
    price_frame["date"] = pd.to_datetime(price_frame["Date"]).dt.strftime("%Y-%m-%d")
    price_frame["close"] = price_frame["Close"].round(2)
    price_points = price_frame[["date", "close"]].to_dict(orient="records")

    try:
        raw_news = stock.news or []
    except Exception as exc:  # pragma: no cover - network/provider failures
        raise HTTPException(
            status_code=502,
            detail=f"Unable to fetch news for {symbol}.",
        ) from exc

    processed_news: list[dict[str, Any]] = []

    for item in raw_news:
        title, link, publisher, published_at = _extract_news_fields(item)
        if not title:
            continue

        published_date = (
            published_at.astimezone(timezone.utc).date().isoformat()
            if published_at
            else None
        )
        score = sentiment_analyzer.polarity_scores(title)["compound"]

        processed_news.append(
            {
                "title": title,
                "link": link,
                "publisher": publisher,
                "published_at": published_at.isoformat() if published_at else None,
                "published_date": published_date,
                "sentiment_score": round(score, 4),
                "sentiment_label": _label_sentiment(score),
            }
        )

    sentiment_points: list[dict[str, Any]] = []
    correlation_score: float | None = None

    sentiment_frame = pd.DataFrame(processed_news)
    if not sentiment_frame.empty and sentiment_frame["published_date"].notna().any():
        daily_sentiment = (
            sentiment_frame.dropna(subset=["published_date"])
            .groupby("published_date", as_index=False)["sentiment_score"]
            .mean()
            .rename(columns={"published_date": "date"})
        )
        daily_sentiment["sentiment_score"] = daily_sentiment["sentiment_score"].round(4)
        sentiment_points = daily_sentiment.to_dict(orient="records")

        correlation_frame = price_frame[["date", "close"]].copy()
        correlation_frame["price_change"] = correlation_frame["close"].pct_change()
        correlation_frame = correlation_frame.merge(daily_sentiment, on="date", how="inner")
        correlation_frame = correlation_frame.dropna(subset=["price_change", "sentiment_score"])

        if (
            len(correlation_frame) >= 2
            and correlation_frame["price_change"].nunique() > 1
            and correlation_frame["sentiment_score"].nunique() > 1
        ):
            correlation_value, _ = pearsonr(
                correlation_frame["price_change"],
                correlation_frame["sentiment_score"],
            )
            if pd.notna(correlation_value):
                correlation_score = round(float(correlation_value), 4)

    return {
        "ticker": symbol,
        "price_data": price_points,
        "daily_sentiment": sentiment_points,
        "news": processed_news,
        "correlation_score": correlation_score,
    }
