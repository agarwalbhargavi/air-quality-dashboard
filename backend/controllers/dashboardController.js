const dashboardService = require("../services/dashboardService");

async function getStatePollution(req, res, next) {
    try {
        const result =
            await dashboardService.getStatePollution();

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
}

async function getCityPollution(req, res, next) {
    try {
        const result =
            await dashboardService.getCityPollution(req.query);

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
}

async function getPollutantTrend(req, res, next) {
    try {
        const result =
            await dashboardService.getPollutantTrend(req.query);

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
}

async function getTopPollutedCities(req, res, next) {
    try {
        const result =
            await dashboardService.getTopPollutedCities(req.query);

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
}

async function getPopulationVsPollution(req, res, next) {
    try {
        const result =
            await dashboardService.getPopulationVsPollution(
                req.query
            );

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
}

async function getSeasonalSwings(req, res, next) {
    try {
        const result =
            await dashboardService.getSeasonalSwings(req.query);

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
}

async function getPopulationWeightage(req, res, next) {
    try {
        const result =
            await dashboardService.getPopulationWeightage(
                req.query
            );

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        next(error);
    }
}

async function getAvailableYears(req, res, next) {
    try {
        const result = await dashboardService.getAvailableYears();

        return res.status(200).json(result);
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getStatePollution,
    getCityPollution,
    getPollutantTrend,
    getTopPollutedCities,
    getPopulationVsPollution,
    getSeasonalSwings,
    getPopulationWeightage,
    getAvailableYears,
};