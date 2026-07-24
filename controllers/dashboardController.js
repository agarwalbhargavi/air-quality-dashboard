const dashboardService = require("../services/dashboardService");

exports.getDashboard = async (req, res) => {

    try {

        const result = await dashboardService.getDashboard(req.query);

        res.json({
            success: true,
            data: result
        });

    } catch (err) {

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};