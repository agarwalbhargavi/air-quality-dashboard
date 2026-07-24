const pool = require("../config/db");


const analysisHandlers = {
    statePollution: getStatePollution,
    cityPollution: getCityPollution,
    pollutantTrend: getPollutantTrend,
    topPollutedCities: getTopPollutedCities,
    populationVsPollution: getPopulationVsPollution,
};

async function getDashboard(query) {

    const { analysis } = query;

    if (!analysis) {
        throw new Error("Query parameter 'analysis' is required.");
    }

    const handler = analysisHandlers[analysis];

    if (!handler) {
        throw new Error(`Unsupported analysis: ${analysis}`);
    }

    return await handler(query);
}

module.exports = {
    getDashboard
};



async function getStatePollution(query) {

    const sql = `
        SELECT
            c.state,
            ROUND(AVG(p.pm25),2) AS average_pm25
        FROM pollution p
        JOIN city_master c
            ON p.city_id = c.city_id
        GROUP BY c.state
        ORDER BY average_pm25 DESC;
    `;

    const result = await pool.query(sql);

    return {
        chart: "bar",
        title: "Average PM2.5 by State",
        data: result.rows
    };
}


async function getCityPollution(query) {

    const { state } = query;

    if (!state)
        throw new Error("State parameter is required.");

    const sql = `
        SELECT
            c.city,
            ROUND(AVG(p.pm25),2) AS average_pm25
        FROM pollution p
        JOIN city_master c
            ON p.city_id = c.city_id
        WHERE c.state = $1
        GROUP BY c.city
        ORDER BY average_pm25 DESC;
    `;

    const result = await pool.query(sql, [state]);

    return {

        chart: "bar",

        title: `Pollution in ${state}`,

        data: result.rows

    };

}



async function getPollutantTrend(query) {

    const { city } = query;

    if (!city)
        throw new Error("City parameter is required.");

    const sql = `
        SELECT

            pollution_date,

            pm25

        FROM pollution p

        JOIN city_master c

        ON c.city_id=p.city_id

        WHERE c.city=$1

        ORDER BY pollution_date;
    `;

    const result = await pool.query(sql, [city]);

    return {

        chart: "line",

        title: `${city} Pollution Trend`,

        data: result.rows

    };

}



async function getTopPollutedCities(query) {

    const limit = query.limit || 10;

    const sql = `
        SELECT

            c.city,

            ROUND(AVG(p.pm25),2) AS average_pm25

        FROM pollution p

        JOIN city_master c

        ON p.city_id=c.city_id

        GROUP BY c.city

        ORDER BY average_pm25 DESC

        LIMIT $1;
    `;

    const result = await pool.query(sql, [limit]);

    return {

        chart: "bar",

        title: "Top Polluted Cities",

        data: result.rows

    };

}



async function getPopulationVsPollution() {

    const sql = `
        SELECT

            c.city,

            pop.population,

            ROUND(AVG(p.pm25),2) AS average_pm25

        FROM pollution p

        JOIN city_master c

            ON p.city_id=c.city_id

        JOIN population pop

            ON c.city_id=pop.city_id

        GROUP BY

            c.city,

            pop.population

        ORDER BY pop.population DESC;
    `;

    const result = await pool.query(sql);

    return {

        chart: "scatter",

        title: "Population vs Pollution",

        data: result.rows

    };

}