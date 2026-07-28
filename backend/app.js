const express = require("express");
const cors = require("cors");

const dashboardRoutes = require(
    "./routes/dashboardRoutes"
);

const app = express();

app.use(
    cors({
        origin: "http://localhost:5173",
    })
);

app.use(express.json());

app.use("/api/dashboard", dashboardRoutes);

app.get("/", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Air Quality API is running",
    });
});

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found",
    });
});

app.use((error, req, res, next) => {
    console.error(error);

    res.status(400).json({
        success: false,
        message: error.message || "Internal server error",
    });
});

module.exports = app;











app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "Route not found."
    });
});

module.exports = app;