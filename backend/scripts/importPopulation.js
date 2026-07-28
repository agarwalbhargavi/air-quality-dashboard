require("dotenv").config();

const fs = require("fs");
const csv = require("csv-parser");
const pool = require("../config/db");

const inputFile = "./transformed_data/population_transformed.csv";

function normalizeCityName(city) {
    const mapping = {
        "Viskhapatnam (vijag)": "Vishakhapatnam",
        "Greater Warangal": "Warangal",
        "New Town Kolkata": "Kolkata",
        "Nashik": "Nasik",
        "Rourkela": "Raurkela",
        "Tiruvanantapuram": "Thiruvananthapuram",
        "Puduchery": "Puducherry",
        "Bengaluru": "Bangalore",
        "Pimpri- Chinchwad": "Pimpri-Chinchwad",
        "Hubli Dharwad": "Hubballi-Dharwad",
        "Kalyandombivali": "Kalyan-Dombivli",
        "Mangalore": "Mangaluru",
        "Allahabad": "Prayagraj",
        "Tirupppur": "Tiruppur",
        "Tiruchirapalli": "Tiruchirappalli"
    };

    return mapping[city.trim()] || city.trim();
}

async function importPopulation() {

    const rows = [];

    fs.createReadStream(inputFile)
        .pipe(csv())
        .on("data", (row) => rows.push(row))

        .on("end", async () => {

            console.log("\n======================================");
            console.log("IMPORTING POPULATION DATA");
            console.log("======================================");

            let imported = 0;
            let skipped = 0;

            const skippedCities = [];

            for (const row of rows) {

                try {

                    let cityName = row.city_name.trim();

                    if (
                        cityName.toLowerCase() === "total" ||
                        cityName.toLowerCase() === "average"
                    ) {
                        skipped++;
                        continue;
                    }

                    cityName = normalizeCityName(cityName);

                    const cityResult = await pool.query(
                        `
                        SELECT city_id
                        FROM city_master
                        WHERE LOWER(city_name)=LOWER($1)
                        LIMIT 1
                        `,
                        [cityName]
                    );

                    if (cityResult.rows.length === 0) {
                        console.log(`City not found : ${cityName}`);
                        skipped++;
                        skippedCities.push(cityName);
                        continue;
                    }

                    const cityId = cityResult.rows[0].city_id;

                    await pool.query(
                        `
                        INSERT INTO population
                        (
                            city_id,
                            population_year,
                            population_count,
                            area_sq_km
                        )
                        VALUES ($1,$2,$3,$4)
                        ON CONFLICT (city_id,population_year)
                        DO NOTHING
                        `,
                        [
                            cityId,
                            Number(row.population_year),
                            Number(row.population_count),
                            row.area_sq_km === ""
                                ? null
                                : Number(row.area_sq_km)
                        ]
                    );

                    imported++;

                } catch (err) {

                    console.log(`Error importing ${row.city_name}`);
                    console.log(err.message);

                    skipped++;
                    skippedCities.push(row.city_name);

                }

            }

            console.log("\n======================================");
            console.log("IMPORT COMPLETED");
            console.log("======================================");

            console.log("Imported :", imported);
            console.log("Skipped :", skipped);

            if (skippedCities.length) {

                console.log("\nSkipped Cities:");

                skippedCities.forEach(city => {
                    console.log("-", city);
                });

            }

            await pool.end();

        })

        .on("error", (err) => {
            console.error("Error reading CSV:", err.message);
        });

}

importPopulation();