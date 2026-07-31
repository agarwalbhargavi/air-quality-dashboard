import { useEffect, useState } from "react";
import {
    fetchSeasonalSwings,
    fetchAvailableYears
} from "../api/dashboardApi";

import {
    ResponsiveContainer,
    BarChart,
    Bar,
    CartesianGrid,
    XAxis,
    YAxis,
    Tooltip,
    Legend
} from "recharts";

function SeasonalSwingsChart() {
    const [season, setSeason] = useState("winter");
    const [year, setYear] = useState("");
    const [availableYears, setAvailableYears] = useState([]);

    const [data, setData] = useState([]);
    const [title, setTitle] = useState("Seasonal Swings");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // Load only the years available in the database
    useEffect(() => {
        async function loadYears() {
            try {
                setError("");

                const response = await fetchAvailableYears();

                console.log("Available years response:", response);

                const years = Array.isArray(response.years)
                    ? response.years
                    : [];

                setAvailableYears(years);

                if (years.length > 0) {
                    // Select the latest available year by default
                    setYear(String(years[years.length - 1]));
                } else {
                    setError("No years were found in the database.");
                }
            } catch (err) {
                console.error("Available years error:", err);

                setError(
                    err.response?.data?.message ||
                    "Unable to load available years."
                );
            }
        }

        loadYears();
    }, []);

    // Load seasonal data whenever season or year changes
    useEffect(() => {
        async function loadSeasonalData() {
            try {
                setLoading(true);
                setError("");

                const response = await fetchSeasonalSwings(
                    season,
                    year
                );

                console.log("Seasonal API response:", response);
                console.log("Seasonal records:", response.data);

                const seasonalData = Array.isArray(response.data)
                    ? response.data
                    : [];

                setData(seasonalData);

                setTitle(
                    response.title ||
                    `Seasonal Swings for ${season} ${year}`
                );
            } catch (err) {
                console.error("Seasonal swings error:", err);

                setError(
                    err.response?.data?.message ||
                    "Unable to load seasonal swings data."
                );

                setData([]);
            } finally {
                setLoading(false);
            }
        }

        // Do not call the API until a year has been loaded
        if (season && year) {
            loadSeasonalData();
        }
    }, [season, year]);

    return (
        <div
            style={{
                width: "100%",
                marginBottom: "60px"
            }}
        >
            <h2>{title}</h2>

            <div
                style={{
                    marginBottom: "20px",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    flexWrap: "wrap"
                }}
            >
                <label htmlFor="season">
                    Select season:
                </label>

                <select
                    id="season"
                    value={season}
                    onChange={(event) =>
                        setSeason(event.target.value)
                    }
                    style={{
                        padding: "8px 12px",
                        borderRadius: "5px"
                    }}
                >
                    <option value="winter">
                        Winter
                    </option>

                    <option value="summer">
                        Summer
                    </option>

                    <option value="monsoon">
                        Monsoon
                    </option>

                    <option value="post-monsoon">
                        Post-monsoon
                    </option>
                </select>

                <label
                    htmlFor="year"
                    style={{
                        marginLeft: "10px"
                    }}
                >
                    Select year:
                </label>

                <select
                    id="year"
                    value={year}
                    onChange={(event) =>
                        setYear(event.target.value)
                    }
                    disabled={availableYears.length === 0}
                    style={{
                        padding: "8px 12px",
                        borderRadius: "5px"
                    }}
                >
                    {availableYears.length === 0 && (
                        <option value="">
                            Loading years...
                        </option>
                    )}

                    {availableYears.map((availableYear) => (
                        <option
                            key={availableYear}
                            value={String(availableYear)}
                        >
                            {availableYear}
                        </option>
                    ))}
                </select>
            </div>

            {loading && (
                <p>Loading seasonal data...</p>
            )}

            {error && (
                <p style={{ color: "red" }}>
                    {error}
                </p>
            )}

            {!loading &&
                !error &&
                year &&
                data.length === 0 && (
                    <p>
                        No seasonal data found for{" "}
                        {season} {year}.
                    </p>
                )}

            {!loading &&
                !error &&
                data.length > 0 && (
                    <div
                        style={{
                            width: "100%",
                            height: 420
                        }}
                    >
                        <ResponsiveContainer
                            width="100%"
                            height="100%"
                        >
                            <BarChart
                                data={data}
                                margin={{
                                    top: 20,
                                    right: 30,
                                    left: 20,
                                    bottom: 70
                                }}
                            >
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                />

                                <XAxis
                                    dataKey="city_name"
                                    angle={-30}
                                    textAnchor="end"
                                    interval={0}
                                />

                                <YAxis
                                    label={{
                                        value: "Average AQI",
                                        angle: -90,
                                        position: "insideLeft"
                                    }}
                                />

                                <Tooltip
                                    formatter={(value) => [
                                        Number(value).toFixed(2),
                                        "Average AQI"
                                    ]}
                                />

                                <Legend />

                                <Bar
                                    dataKey="average_aqi"
                                    fill="#ff7300"
                                    name="Average AQI"
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
        </div>
    );
}

export default SeasonalSwingsChart;