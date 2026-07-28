import axios from "axios";

const api = axios.create({
    baseURL: "http://localhost:3000/api/dashboard"
});

export const fetchSeasonalSwings = async (season) => {
    const response = await api.get("/seasonal-swings", {
        params: {
            season: season
        }
    });

    return response.data;
};

export const fetchPopulationWeightage = async () => {
    const response = await api.get("/population-weightage");

    return response.data;
};