import axios from "axios";

const api = axios.create({
    baseURL: "http://localhost:3000/api/dashboard"
});

export const fetchSeasonalSwings = async (season, year) => {
    const response = await api.get("/seasonal-swings", {
        params: {
            season,
            year
        }
    });

    // Returns the complete backend JSON:
    // { success, chart, title, filters, data }
    return response.data;
};

export const fetchAvailableYears = async () => {
    const response = await api.get("/available-years");

    // Returns the complete backend JSON:
    // { success, years }
    return response.data;
};

export const fetchPopulationWeightage = async () => {
    const response = await api.get("/population-weightage");
    return response.data;
};