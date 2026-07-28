import { useEffect, useState } from "react";
import { fetchPopulationWeightage } from "../api/dashboardApi";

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

function PopulationWeightageChart() {
    const [data, setData] = useState([]);
    const [title, setTitle] = useState(
        "Population-Weighted AQI"
    );
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true);
                setError("");

                const response =
                    await fetchPopulationWeightage();

                setData(response.data || []);
                setTitle(
                    response.title ||
                    "Population-Weighted AQI"
                );
            } catch (err) {
                console.error(
                    "Population weightage error:",
                    err
                );

                setError(
                    err.response?.data?.message ||
                    "Unable to load population weightage data."
                );

                setData([]);
            } finally {
                setLoading(false);
            }
        }

        loadData();
    }, []);

    return (
        <div
            style={{
                width: "100%",
                marginBottom: "60px"
            }}
        >
            <h2>{title}</h2>

            {loading && (
                <p>Loading population weightage data...</p>
            )}

            {error && (
                <p style={{ color: "red" }}>
                    {error}
                </p>
            )}

            {!loading && !error && data.length === 0 && (
                <p>No population weightage data found.</p>
            )}

            {!loading && !error && data.length > 0 && (
                <div style={{ width: "100%", height: 450 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            data={data}
                            margin={{
                                top: 20,
                                right: 30,
                                left: 20,
                                bottom: 80
                            }}
                        >
                            <CartesianGrid strokeDasharray="3 3" />

                            <XAxis
                                dataKey="city_name"
                                angle={-35}
                                textAnchor="end"
                                interval={0}
                            />

                            <YAxis
                                label={{
                                    value:
                                        "Population-Weighted AQI",
                                    angle: -90,
                                    position: "insideLeft"
                                }}
                            />

                            <Tooltip
                                formatter={(value, name) => {
                                    if (
                                        name ===
                                        "Population-Weighted AQI"
                                    ) {
                                        return [
                                            Number(value).toFixed(2),
                                            name
                                        ];
                                    }

                                    return [value, name];
                                }}
                            />

                            <Legend />

                            <Bar
                                dataKey="population_weighted_aqi"
                                fill="#4CAF50"
                                name="Population-Weighted AQI"
                            />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );
}

export default PopulationWeightageChart;