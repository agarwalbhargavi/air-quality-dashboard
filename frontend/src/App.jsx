import StatePollutionChart from "./charts/StatePollutionChart";
import "./App.css";

function App() {
    return (
        <main className="dashboard">
            <header className="dashboard-header">
                <h1>Air Quality Monitoring Dashboard</h1>
                <p>
                    State-wise average PM2.5 levels across India
                </p>
            </header>

            <div className="chart-card">
                <StatePollutionChart />
            </div>
        </main>
    );
}

export default App;
