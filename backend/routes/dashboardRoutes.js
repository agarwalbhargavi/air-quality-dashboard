const express = require("express");

const dashboardController = require(
    "../controllers/dashboardController"
);

const router = express.Router();

router.get(
    "/state-pollution",
    dashboardController.getStatePollution
);

router.get(
    "/city-pollution",
    dashboardController.getCityPollution
);

router.get(
    "/pollutant-trend",
    dashboardController.getPollutantTrend
);

router.get(
    "/top-polluted-cities",
    dashboardController.getTopPollutedCities
);

router.get(
    "/population-vs-pollution",
    dashboardController.getPopulationVsPollution
);

router.get(
    "/seasonal-swings",
    dashboardController.getSeasonalSwings
);

router.get(
    "/population-weightage",
    dashboardController.getPopulationWeightage
);

router.get("/available-years", dashboardController.getAvailableYears);

module.exports = router;