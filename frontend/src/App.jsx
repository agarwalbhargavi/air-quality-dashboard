import SeasonalSwingsChart from "./components/SeasonalSwingsChart.jsx";
import PopulationWeightageChart from "./components/PopulationWeightageChart.jsx";

function App() {
    return (
        <div
            style={{
                width: "90%",
                margin: "auto",
                paddingTop: "30px"
            }}
        >
            <SeasonalSwingsChart />
            <PopulationWeightageChart />
        </div>
    );
}

export default App;