const fs = require("fs");
const csv = require("csv-parser");

// Create reports folder if it doesn't exist
if (!fs.existsSync("./reports")) {
    fs.mkdirSync("./reports");
}

const rows = [];

fs.createReadStream("./raw_data/population.csv")
    .pipe(csv())
    .on("data", (row) => {
        rows.push(row);
    })
    .on("end", () => {

        console.log("\n======================================");
        console.log("      POPULATION DATA PROFILE");
        console.log("======================================");

        if (rows.length === 0) {
            console.log("No data found in CSV.");
            return;
        }

        // Total rows
        console.log("\nTotal Rows:", rows.length);

        // Columns
        const columns = Object.keys(rows[0]);

        console.log("Total Columns:", columns.length);

        console.log("\nColumn Names:");

        columns.forEach((column) => {
            console.log("-", column);
        });

        // Unique cities
        const cities = new Set();

        rows.forEach((row) => {
            cities.add(row.City.trim());
        });

        console.log("\nUnique Cities:", cities.size);

        // Missing values
        let missingCity = 0;
        let missingPopulation = 0;
        let missingArea = 0;
        let missingDensity = 0;

        rows.forEach((row) => {

            if (!row.City || row.City.trim() === "") {
                missingCity++;
            }

            if (!row["ABD Population"]) {
                missingPopulation++;
            }

            if (!row["ABD Area (sq. km)"]) {
                missingArea++;
            }

            if (!row["ABD Population Density"]) {
                missingDensity++;
            }

        });

        console.log("\nMissing Values");
        console.log("----------------------------");
        console.log("City:", missingCity);
        console.log("Population:", missingPopulation);
        console.log("Area:", missingArea);
        console.log("Population Density:", missingDensity);

        // Duplicate cities
        const cityFrequency = {};

        rows.forEach((row) => {

            const city = row.City.trim();

            cityFrequency[city] = (cityFrequency[city] || 0) + 1;

        });

        const duplicateCities = Object.entries(cityFrequency)
            .filter(([city, count]) => count > 1);

        console.log("\nDuplicate Cities:", duplicateCities.length);

        // Population statistics
        let minimumPopulation = Infinity;
        let maximumPopulation = -Infinity;
        let totalPopulation = 0;
        let validPopulationCount = 0;

        rows.forEach((row) => {

            const value = Number(
                String(row["ABD Population"]).replace(/,/g, "")
            );

            if (!isNaN(value)) {

                if (value < minimumPopulation) {
                    minimumPopulation = value;
                }

                if (value > maximumPopulation) {
                    maximumPopulation = value;
                }

                totalPopulation += value;
                validPopulationCount++;

            }

        });

        const averagePopulation =
            totalPopulation / validPopulationCount;

        console.log("\nPopulation Statistics");
        console.log("----------------------------");
        console.log("Minimum Population:", minimumPopulation);
        console.log("Maximum Population:", maximumPopulation);
        console.log(
            "Average Population:",
            averagePopulation.toFixed(2)
        );

        // Area statistics
        let minimumArea = Infinity;
        let maximumArea = -Infinity;

        rows.forEach((row) => {

            const value = Number(
                String(row["ABD Area (sq. km)"]).replace(/,/g, "")
            );

            if (!isNaN(value)) {

                if (value < minimumArea) {
                    minimumArea = value;
                }

                if (value > maximumArea) {
                    maximumArea = value;
                }

            }

        });

        console.log("\nArea Statistics");
        console.log("----------------------------");
        console.log("Minimum Area:", minimumArea);
        console.log("Maximum Area:", maximumArea);

        // Report object
        const report = {

            totalRows: rows.length,

            totalColumns: columns.length,

            columnNames: columns,

            uniqueCities: cities.size,

            missingValues: {
                city: missingCity,
                population: missingPopulation,
                area: missingArea,
                populationDensity: missingDensity
            },

            duplicateCities: duplicateCities.length,

            minimumPopulation,

            maximumPopulation,

            averagePopulation,

            minimumArea,

            maximumArea

        };

        // Save report
        fs.writeFileSync(
            "./reports/population_profile.json",
            JSON.stringify(report, null, 4)
        );

        console.log("\nReport saved successfully!");
        console.log("Location: ./reports/population_profile.json");

    })
    .on("error", (error) => {

        console.error("Error reading CSV:", error.message);

    });