import { useEffect, useState } from "react";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from "recharts";

import { fetchStatePollution } from "../api/dashboardApi";

function StatePollutionChart() {
    const [chartData, setChartData] = useState([]);
    const [title, setTitle] = useState("");
    const [unit, setUnit] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        async function loadStatePollution() {
            try {
                setLoading(true);
                setError("");

                const result = await fetchStatePollution();

                const formattedData = result.data.map((item) => ({
                    state_name: item.state_name,
                    average_pm25: Number(item.average_pm25),
                }));

                setChartData(formattedData);
                setTitle(result.title);
                setUnit(result.unit);
            } catch (err) {
                console.error(err);

                setError(
                    err.response?.data?.message ||
                        "Unable to load state pollution data."
                );
            } finally {
                setLoading(false);
            }
        }

        loadStatePollution();
    }, []);

    if (loading) {
        return <p>Loading pollution data...</p>;
    }

    if (error) {
        return <p>{error}</p>;
    }

    return (
        <section>
            <h2>{title}</h2>

            <div style={{ width: "100%", height: "500px" }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={chartData}
                        margin={{
                            top: 20,
                            right: 30,
                            left: 20,
                            bottom: 100,
                        }}
                    >
                        <CartesianGrid strokeDasharray="3 3" />

                        <XAxis
                            dataKey="state_name"
                            angle={-45}
                            textAnchor="end"
                            interval={0}
                            height={120}
                        />

                        <YAxis
                            label={{
                                value: unit,
                                angle: -90,
                                position: "insideLeft",
                            }}
                        />

                        <Tooltip
                            formatter={(value) => [
                                `${value} ${unit}`,
                                "Average PM2.5",
                            ]}
                        />

                        <Bar
                            dataKey="average_pm25"
                            name="Average PM2.5"
                        />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </section>
    );
}

export default StatePollutionChart;