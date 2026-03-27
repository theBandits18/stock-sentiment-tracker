import { useEffect, useState } from "react";
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Title,
  Tooltip,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
);

const DEFAULT_TICKER = "AAPL";
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

function formatScore(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "N/A";
  }

  return Number(value).toFixed(3);
}

function sentimentBadgeClass(label) {
  if (label === "positive") {
    return "badge positive";
  }

  if (label === "negative") {
    return "badge negative";
  }

  return "badge neutral";
}

function App() {
  const [tickerInput, setTickerInput] = useState(DEFAULT_TICKER);
  const [activeTicker, setActiveTicker] = useState(DEFAULT_TICKER);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function fetchAnalysis() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`${API_BASE_URL}/analyze/${activeTicker}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.detail || "Unable to analyze that ticker.");
        }

        const payload = await response.json();
        setAnalysis(payload);
      } catch (err) {
        if (err.name === "AbortError") {
          return;
        }

        setAnalysis(null);
        setError(err.message || "Something went wrong while fetching data.");
      } finally {
        setLoading(false);
      }
    }

    fetchAnalysis();

    return () => controller.abort();
  }, [activeTicker]);

  function handleSubmit(event) {
    event.preventDefault();
    const normalizedTicker = tickerInput.trim().toUpperCase();

    if (!normalizedTicker) {
      setError("Enter a ticker symbol to analyze.");
      return;
    }

    setActiveTicker(normalizedTicker);
  }

  const sentimentMap = new Map(
    (analysis?.daily_sentiment || []).map((item) => [item.date, item.sentiment_score]),
  );

  const labels = analysis?.price_data?.map((point) => point.date) || [];
  const closeValues = analysis?.price_data?.map((point) => point.close) || [];
  const sentimentValues = labels.map((date) => sentimentMap.get(date) ?? null);

  const chartData = {
    labels,
    datasets: [
      {
        label: "Closing Price",
        data: closeValues,
        yAxisID: "yPrice",
        borderColor: "#19c37d",
        backgroundColor: "rgba(25, 195, 125, 0.16)",
        fill: true,
        tension: 0.35,
        pointRadius: 0,
        pointHoverRadius: 4,
      },
      {
        label: "Daily Sentiment",
        data: sentimentValues,
        yAxisID: "ySentiment",
        borderColor: "#ff6b57",
        backgroundColor: "#ff6b57",
        fill: false,
        tension: 0.25,
        pointRadius: 2,
        pointHoverRadius: 5,
        spanGaps: true,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: "index",
      intersect: false,
    },
    plugins: {
      legend: {
        labels: {
          color: "#f4f0ea",
          font: {
            family: "Space Grotesk",
            size: 12,
          },
        },
      },
      tooltip: {
        backgroundColor: "rgba(17, 24, 39, 0.94)",
      },
    },
    scales: {
      x: {
        ticks: {
          color: "rgba(244, 240, 234, 0.75)",
          maxTicksLimit: 10,
        },
        grid: {
          color: "rgba(255, 255, 255, 0.06)",
        },
      },
      yPrice: {
        type: "linear",
        position: "left",
        ticks: {
          color: "#19c37d",
        },
        grid: {
          color: "rgba(255, 255, 255, 0.08)",
        },
        title: {
          display: true,
          text: "Closing Price",
          color: "#19c37d",
        },
      },
      ySentiment: {
        type: "linear",
        position: "right",
        min: -1,
        max: 1,
        ticks: {
          color: "#ff6b57",
        },
        grid: {
          drawOnChartArea: false,
        },
        title: {
          display: true,
          text: "Sentiment Score",
          color: "#ff6b57",
        },
      },
    },
  };

  return (
    <div className="page-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <main className="dashboard">
        <section className="hero-card">
          <div>
            <p className="eyebrow">Market Mood Dashboard</p>
            <h1>Stock News Sentiment Tracker</h1>
            <p className="hero-copy">
              Compare six months of closing prices against VADER-scored headline
              sentiment and see whether market mood lined up with price moves.
            </p>
          </div>

          <form className="search-panel" onSubmit={handleSubmit}>
            <label htmlFor="ticker-input">Enter ticker</label>
            <div className="search-row">
              <input
                id="ticker-input"
                value={tickerInput}
                onChange={(event) => setTickerInput(event.target.value.toUpperCase())}
                placeholder="AAPL"
                maxLength={10}
              />
              <button type="submit" disabled={loading}>
                {loading ? "Analyzing..." : "Analyze"}
              </button>
            </div>
          </form>
        </section>

        <section className="summary-grid">
          <article className="stat-card">
            <span className="stat-label">Active Ticker</span>
            <strong>{analysis?.ticker || activeTicker}</strong>
          </article>

          <article className="stat-card">
            <span className="stat-label">Correlation Score</span>
            <strong>{formatScore(analysis?.correlation_score)}</strong>
            <p>
              Pearson correlation between daily sentiment and daily price change.
            </p>
          </article>

          <article className="stat-card">
            <span className="stat-label">News Headlines</span>
            <strong>{analysis?.news?.length ?? 0}</strong>
            <p>Latest ticker-specific headlines returned by Yahoo Finance.</p>
          </article>
        </section>

        {error ? <div className="status-banner error">{error}</div> : null}
        {loading ? <div className="status-banner">Loading market narrative...</div> : null}

        <section className="chart-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Trend View</p>
              <h2>Price vs. Sentiment</h2>
            </div>
          </div>

          <div className="chart-wrap">
            <Line data={chartData} options={chartOptions} />
          </div>
        </section>

        <section className="feed-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Headline Feed</p>
              <h2>Scored News</h2>
            </div>
          </div>

          <div className="feed-list">
            {(analysis?.news || []).length === 0 && !loading ? (
              <div className="empty-state">
                No headlines were returned for this ticker.
              </div>
            ) : null}

            {(analysis?.news || []).map((item) => (
              <article className="news-item" key={`${item.title}-${item.published_at || "na"}`}>
                <div className="news-meta">
                  <span className={sentimentBadgeClass(item.sentiment_label)}>
                    {item.sentiment_label}
                  </span>
                  <span className="score-pill">{formatScore(item.sentiment_score)}</span>
                  <span className="publisher">{item.publisher || "Unknown source"}</span>
                </div>

                <a
                  href={item.link || "#"}
                  target="_blank"
                  rel="noreferrer"
                  className={`headline-link ${item.link ? "" : "disabled-link"}`}
                  onClick={(event) => {
                    if (!item.link) {
                      event.preventDefault();
                    }
                  }}
                >
                  {item.title}
                </a>

                <p className="published-at">
                  {item.published_at
                    ? new Date(item.published_at).toLocaleString()
                    : "Publish time unavailable"}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
