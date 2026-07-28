import axios from "axios";

const dashboardApi = axios.create({
    baseURL: "http://localhost:3000/api/dashboard",
});

export async function fetchStatePollution() {
    const response = await dashboardApi.get("/state-pollution");
    return response.data;
}