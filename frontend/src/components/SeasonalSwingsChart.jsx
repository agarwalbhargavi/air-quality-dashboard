import { useEffect, useState } from "react";
import { fetchSeasonalSwings } from "../api/dashboardApi";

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
    const [data, setData] = useState([]);
    const [title, setTitle] = useState("Seasonal Swings");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true);
                setError("");

                const response = await fetchSeasonalSwings(season);

                setData(response.data || []);
                setTitle(response.title || "Seasonal Swings");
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

        loadData();
    }, [season]);

    return (
        <div
            style={{
                width: "100%",
                marginBottom: "60px"
            }}
        >
            <h2>{title}</h2>

            <div style={{ marginBottom: "20px" }}>
                <label htmlFor="season">
                    Select season:
                </label>

                <select
                    id="season"
                    value={season}
                    onChange={(event) => setSeason(event.target.value)}
                    style={{
                        marginLeft: "10px",
                        padding: "8px 12px",
                        borderRadius: "5px"
                    }}
                >
                    <option value="winter">Winter</option>
                    <option value="summer">Summer</option>
                    <option value="monsoon">Monsoon</option>
                    <option value="post-monsoon">
                        Post-monsoon
                    </option>
                </select>
            </div>

            {loading && <p>Loading seasonal data...</p>}

            {error && (
                <p style={{ color: "red" }}>
                    {error}
                </p>
            )}

            {!loading && !error && data.length === 0 && (
                <p>No seasonal data found.</p>
            )}

            {!loading && !error && data.length > 0 && (
                <div style={{ width: "100%", height: 420 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            data={data}
                            margin={{
                                top: 20,
                                right: 30,
                                left: 20,
                                bottom: 70
                            }}
                        >
                            <CartesianGrid strokeDasharray="3 3" />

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