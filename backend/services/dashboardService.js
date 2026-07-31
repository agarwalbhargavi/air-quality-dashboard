const pool = require("../config/db");

/*
|--------------------------------------------------------------------------
| Dashboard Analysis Handlers
|--------------------------------------------------------------------------
|
| Each analysis value received from the API is mapped to one handler.
|
| Example:
| /api/dashboard?analysis=statePollution
| /api/dashboard?analysis=cityPollution&state=Rajasthan
| /api/dashboard?analysis=pollutantTrend&city=Delhi
|
*/

const analysisHandlers = {
    statePollution: getStatePollution,
    cityPollution: getCityPollution,
    pollutantTrend: getPollutantTrend,
    topPollutedCities: getTopPollutedCities,
    populationVsPollution: getPopulationVsPollution,
    seasonalSwings: getSeasonalSwings,
    populationWeightage: getPopulationWeightage,
};


/*
|--------------------------------------------------------------------------
| Main Dashboard Service
|--------------------------------------------------------------------------
*/

async function getDashboard(query = {}) {
    const { analysis } = query;

    if (!analysis) {
        throw new Error("Query parameter 'analysis' is required.");
    }

    const handler = analysisHandlers[analysis];

    if (!handler) {
        throw new Error(
            `Unsupported analysis '${analysis}'. Supported analyses are: ${Object.keys(
                analysisHandlers
            ).join(", ")}`
        );
    }

    return await handler(query);
}


/*
|--------------------------------------------------------------------------
| 1. Average PM2.5 by State
|--------------------------------------------------------------------------
|
| Tables used:
| pollution_city_day
| city_master
| state_master
|
*/

async function getStatePollution() {
    const sql = `
        SELECT
            sm.state_name,
            ROUND(AVG(pcd.pm25)::numeric, 2) AS average_pm25
        FROM pollution_city_day pcd
        INNER JOIN city_master cm
            ON pcd.city_id = cm.city_id
        INNER JOIN state_master sm
            ON cm.state_id = sm.state_id
        WHERE pcd.pm25 IS NOT NULL
        GROUP BY
            sm.state_id,
            sm.state_name
        ORDER BY
            average_pm25 DESC;
    `;

    const result = await pool.query(sql);

    return {
        chart: "bar",
        title: "Average PM2.5 by State",
        xAxis: "state_name",
        yAxis: "average_pm25",
        unit: "µg/m³",
        data: result.rows,
    };
}


/*
|--------------------------------------------------------------------------
| 2. Average PM2.5 by City for a Selected State
|--------------------------------------------------------------------------
|
| Required parameter:
| state
|
| Example:
| ?analysis=cityPollution&state=Rajasthan
|
*/

async function getCityPollution(query) {
    const state = cleanText(query.state);

    if (!state) {
        throw new Error("State parameter is required.");
    }

    const sql = `
        SELECT
            cm.city_name,
            sm.state_name,
            ROUND(AVG(pcd.pm25)::numeric, 2) AS average_pm25
        FROM pollution_city_day pcd
        INNER JOIN city_master cm
            ON pcd.city_id = cm.city_id
        INNER JOIN state_master sm
            ON cm.state_id = sm.state_id
        WHERE LOWER(sm.state_name) = LOWER($1)
          AND pcd.pm25 IS NOT NULL
        GROUP BY
            cm.city_id,
            cm.city_name,
            sm.state_name
        ORDER BY
            average_pm25 DESC;
    `;

    const result = await pool.query(sql, [state]);

    if (result.rows.length === 0) {
        throw new Error(
            `No pollution records were found for state '${state}'.`
        );
    }

    return {
        chart: "bar",
        title: `Average PM2.5 in ${result.rows[0].state_name}`,
        xAxis: "city_name",
        yAxis: "average_pm25",
        unit: "µg/m³",
        filters: {
            state: result.rows[0].state_name,
        },
        data: result.rows,
    };
}


/*
|--------------------------------------------------------------------------
| 3. Pollutant Trend for a City
|--------------------------------------------------------------------------
|
| Required parameter:
| city
|
| Optional parameter:
| pollutant
|
| Supported pollutants:
| pm25, pm10, no, no2, nox, nh3, co, so2, o3, benzene,
| toluene, xylene and aqi
|
| Example:
| ?analysis=pollutantTrend&city=Delhi&pollutant=pm25
|
*/

async function getPollutantTrend(query) {
    const city = cleanText(query.city);
    const pollutant = normalizePollutant(query.pollutant || "pm25");

    if (!city) {
        throw new Error("City parameter is required.");
    }

    /*
     * The pollutant column cannot be supplied through a SQL placeholder.
     * It is safe here because normalizePollutant() only returns values from
     * a fixed whitelist.
     */

    const sql = `
        SELECT
            pcd.observation_date,
            ROUND(AVG(pcd.${pollutant})::numeric, 2) AS pollutant_value
        FROM pollution_city_day pcd
        INNER JOIN city_master cm
            ON pcd.city_id = cm.city_id
        WHERE LOWER(cm.city_name) = LOWER($1)
          AND pcd.${pollutant} IS NOT NULL
        GROUP BY
            pcd.observation_date
        ORDER BY
            pcd.observation_date ASC;
    `;

    const result = await pool.query(sql, [city]);

    if (result.rows.length === 0) {
        throw new Error(
            `No ${getPollutantLabel(
                pollutant
            )} records were found for city '${city}'.`
        );
    }

    return {
        chart: "line",
        title: `${city} ${getPollutantLabel(pollutant)} Trend`,
        xAxis: "observation_date",
        yAxis: "pollutant_value",
        unit: getPollutantUnit(pollutant),
        filters: {
            city,
            pollutant,
        },
        data: result.rows,
    };
}


/*
|--------------------------------------------------------------------------
| 4. Top Polluted Cities
|--------------------------------------------------------------------------
|
| Optional parameters:
| limit
| metric
|
| Supported metrics:
| aqi or pm25
|
| Examples:
| ?analysis=topPollutedCities
| ?analysis=topPollutedCities&limit=5
| ?analysis=topPollutedCities&metric=pm25
|
*/

async function getTopPollutedCities(query) {
    const limit = parseLimit(query.limit, 10, 1, 100);
    const metric = normalizeTopCityMetric(query.metric || "aqi");

    const sql = `
        SELECT
            cm.city_name,
            sm.state_name,
            ROUND(AVG(pcd.${metric})::numeric, 2) AS average_value
        FROM pollution_city_day pcd
        INNER JOIN city_master cm
            ON pcd.city_id = cm.city_id
        INNER JOIN state_master sm
            ON cm.state_id = sm.state_id
        WHERE pcd.${metric} IS NOT NULL
        GROUP BY
            cm.city_id,
            cm.city_name,
            sm.state_name
        ORDER BY
            average_value DESC
        LIMIT $1;
    `;

    const result = await pool.query(sql, [limit]);

    return {
        chart: "bar",
        title: `Top ${limit} Cities by Average ${getPollutantLabel(metric)}`,
        xAxis: "city_name",
        yAxis: "average_value",
        unit: getPollutantUnit(metric),
        filters: {
            metric,
            limit,
        },
        data: result.rows,
    };
}


/*
|--------------------------------------------------------------------------
| 5. Population versus Average Pollution
|--------------------------------------------------------------------------
|
| Optional parameter:
| metric
|
| Supported metrics:
| aqi or pm25
|
| This produces a scatter plot:
|
| X-axis = population
| Y-axis = average pollution value
|
*/

async function getPopulationVsPollution(query) {
    const metric = normalizeTopCityMetric(query.metric || "aqi");

    const sql = `
        SELECT
            cm.city_name,
            sm.state_name,
            MAX(pop.population)::bigint AS population,
            ROUND(AVG(pcd.${metric})::numeric, 2) AS average_value
        FROM pollution_city_day pcd
        INNER JOIN city_master cm
            ON pcd.city_id = cm.city_id
        INNER JOIN state_master sm
            ON cm.state_id = sm.state_id
        INNER JOIN population pop
            ON cm.city_id = pop.city_id
        WHERE pcd.${metric} IS NOT NULL
          AND pop.population IS NOT NULL
          AND pop.population > 0
        GROUP BY
            cm.city_id,
            cm.city_name,
            sm.state_name
        ORDER BY
            population DESC;
    `;

    const result = await pool.query(sql);

    return {
        chart: "scatter",
        title: `Population versus Average ${getPollutantLabel(metric)}`,
        xAxis: "population",
        yAxis: "average_value",
        unit: getPollutantUnit(metric),
        filters: {
            metric,
        },
        data: result.rows,
    };
}


/*
|--------------------------------------------------------------------------
| 6. Seasonal Swings
|--------------------------------------------------------------------------
|
| Returns the five cities with the worst average AQI in a selected season.
|
| Required parameter:
| season
|
| Supported seasons:
| winter
| summer
| monsoon
| post-monsoon
|
| Seasonal mapping used:
|
| Winter       : December, January, February
| Summer       : March, April, May
| Monsoon      : June, July, August, September
| Post-monsoon : October, November
|
| Example:
| ?analysis=seasonalSwings&season=winter
|
*/

async function getSeasonalSwings(query) {
    const season = normalizeSeason(query.season);
    const year = parseInt(query.year);

    if (!season) {
        throw new Error(
            "Season parameter is required. Supported seasons are winter, summer, monsoon and post-monsoon."
        );
    }

    const months = getSeasonMonths(season);

    const sql = `
        SELECT
            cm.city_name,
            sm.state_name,
            ROUND(AVG(pcd.aqi)::numeric, 2) AS average_aqi,
            COUNT(*)::integer AS reading_count
        FROM pollution_city_day pcd
        INNER JOIN city_master cm
            ON pcd.city_id = cm.city_id
        INNER JOIN state_master sm
            ON cm.state_id = sm.state_id
        WHERE pcd.aqi IS NOT NULL
          AND EXTRACT(MONTH FROM pcd.observation_date)::integer = ANY($1::integer[])
          AND EXTRACT(YEAR FROM pcd.observation_date) = $2
          GROUP BY
            cm.city_id,
            cm.city_name,
            sm.state_name
        ORDER BY
            average_aqi DESC
        LIMIT 5;
    `;

    const result = await pool.query(sql, [months, year]);

    return {
        chart: "bar",
        title: `Top 5 Cities with the Worst AQI in ${formatSeasonName(
            season
        )} ${year}`,
        xAxis: "city_name",
        yAxis: "average_aqi",
        unit: "AQI",
        filters: {
            season,
            year,
            months,
        },
        data: result.rows,
    };
}


/*
|--------------------------------------------------------------------------
| 7. Population-Weighted AQI
|--------------------------------------------------------------------------
|
| This is different from a normal population-versus-AQI scatter plot.
|
| Population-weighted AQI indicates how much each city's AQI contributes
| after considering the number of people exposed to it.
|
| Formula:
|
| population_weighted_aqi
| =
| city_average_aqi × city_population / total_population
|
| Optional parameter:
| limit
|
| Example:
| ?analysis=populationWeightage&limit=10
|
*/

async function getPopulationWeightage(query) {
    const limit = parseLimit(query.limit, 10, 1, 100);

    const sql = `
        WITH city_aqi AS (
            SELECT
                cm.city_id,
                cm.city_name,
                sm.state_name,
                MAX(pop.population_count)::bigint AS population,
                AVG(pcd.aqi) AS average_aqi
            FROM pollution_city_day pcd
            INNER JOIN city_master cm
                ON pcd.city_id = cm.city_id
            INNER JOIN state_master sm
                ON cm.state_id = sm.state_id
            INNER JOIN population pop
                ON cm.city_id = pop.city_id
            WHERE pcd.aqi IS NOT NULL
              AND pop.population_count IS NOT NULL
              AND pop.population_count > 0
            GROUP BY
                cm.city_id,
                cm.city_name,
                sm.state_name
        ),
        weighted_data AS (
            SELECT
                city_name,
                state_name,
                population,
                average_aqi,
                SUM(population) OVER () AS total_population
            FROM city_aqi
        )
        SELECT
            city_name,
            state_name,
            population,
            ROUND(average_aqi::numeric, 2) AS average_aqi,
            ROUND(
                (
                    average_aqi
                    *
                    population
                    /
                    NULLIF(total_population, 0)
                )::numeric,
                2
            ) AS population_weighted_aqi
        FROM weighted_data
        ORDER BY
            population_weighted_aqi DESC
        LIMIT $1;
    `;

    const result = await pool.query(sql, [limit]);

    return {
        chart: "bar",
        title: `Top ${limit} Cities by Population-Weighted AQI`,
        xAxis: "city_name",
        yAxis: "population_weighted_aqi",
        unit: "Weighted AQI",
        filters: {
            limit,
        },
        data: result.rows,
    };
}


/*
|--------------------------------------------------------------------------
| Helper Functions
|--------------------------------------------------------------------------
*/

function cleanText(value) {
    if (typeof value !== "string") {
        return null;
    }

    const cleanedValue = value.trim();

    return cleanedValue || null;
}


function parseLimit(value, defaultValue, minimum, maximum) {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }

    const parsedValue = Number.parseInt(value, 10);

    if (!Number.isInteger(parsedValue)) {
        throw new Error("Limit must be a valid integer.");
    }

    if (parsedValue < minimum || parsedValue > maximum) {
        throw new Error(
            `Limit must be between ${minimum} and ${maximum}.`
        );
    }

    return parsedValue;
}


function normalizePollutant(value) {
    const normalizedValue = String(value)
        .trim()
        .toLowerCase()
        .replaceAll(".", "")
        .replaceAll("-", "")
        .replaceAll("_", "");

    const pollutantColumns = {
        pm25: "pm25",
        pm10: "pm10",
        no: "no",
        no2: "no2",
        nox: "nox",
        nh3: "nh3",
        co: "co",
        so2: "so2",
        o3: "o3",
        ozone: "o3",
        benzene: "benzene",
        toluene: "toluene",
        xylene: "xylene",
        aqi: "aqi",
    };

    const pollutant = pollutantColumns[normalizedValue];

    if (!pollutant) {
        throw new Error(
            "Unsupported pollutant. Supported pollutants are pm25, pm10, no, no2, nox, nh3, co, so2, o3, benzene, toluene, xylene and aqi."
        );
    }

    return pollutant;
}


function normalizeTopCityMetric(value) {
    const metric = normalizePollutant(value);

    if (!["aqi", "pm25"].includes(metric)) {
        throw new Error(
            "Metric must be either 'aqi' or 'pm25'."
        );
    }

    return metric;
}


function getPollutantLabel(pollutant) {
    const labels = {
        pm25: "PM2.5",
        pm10: "PM10",
        no: "NO",
        no2: "NO₂",
        nox: "NOx",
        nh3: "NH₃",
        co: "CO",
        so2: "SO₂",
        o3: "Ozone",
        benzene: "Benzene",
        toluene: "Toluene",
        xylene: "Xylene",
        aqi: "AQI",
    };

    return labels[pollutant] || pollutant;
}


function getPollutantUnit(pollutant) {
    if (pollutant === "aqi") {
        return "AQI";
    }

    if (pollutant === "co") {
        return "mg/m³";
    }

    return "µg/m³";
}


function normalizeSeason(value) {
    if (typeof value !== "string") {
        return null;
    }

    const normalizedValue = value
        .trim()
        .toLowerCase()
        .replaceAll("_", "-")
        .replace(/\s+/g, "-");

    const seasonAliases = {
        winter: "winter",
        summer: "summer",
        monsoon: "monsoon",
        rainy: "monsoon",
        rainyseason: "monsoon",
        "rainy-season": "monsoon",
        postmonsoon: "post-monsoon",
        "post-monsoon": "post-monsoon",
        autumn: "post-monsoon",
    };

    const season = seasonAliases[normalizedValue];

    if (!season) {
        throw new Error(
            "Unsupported season. Supported seasons are winter, summer, monsoon and post-monsoon."
        );
    }

    return season;
}


function getSeasonMonths(season) {
    const seasonMonths = {
        winter: [12, 1, 2],
        summer: [3, 4, 5],
        monsoon: [6, 7, 8, 9],
        "post-monsoon": [10, 11],
    };

    return seasonMonths[season];
}


function formatSeasonName(season) {
    if (season === "post-monsoon") {
        return "Post-Monsoon";
    }

    return season.charAt(0).toUpperCase() + season.slice(1);
}
async function getAvailableYears() {
    const sql = `
        SELECT DISTINCT
            EXTRACT(YEAR FROM observation_date)::integer AS year
        FROM pollution_city_day
        WHERE observation_date IS NOT NULL
        ORDER BY year;
    `;

    const result = await pool.query(sql);

    return {
        years: result.rows.map(row => row.year)
    };
}

/*
|--------------------------------------------------------------------------
| Exports
|--------------------------------------------------------------------------
*/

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