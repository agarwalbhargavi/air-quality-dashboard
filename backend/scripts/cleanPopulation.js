const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { createObjectCsvWriter } = require("csv-writer");

const inputFile = "./raw_data/population.csv";
const outputDirectory = "./cleaned_data";
const outputFile = path.join(outputDirectory, "population_clean.csv");

if (!fs.existsSync(outputDirectory)) {
    fs.mkdirSync(outputDirectory, { recursive: true });
}

const cleanedRows = [];
let totalRows = 0;
let droppedRows = 0;

function cleanText(value) {
    if (value === undefined || value === null) {
        return "";
    }

    return String(value)
        .trim()
        .replace(/\s+/g, " ");
}

function cleanNumber(value) {
    if (value === undefined || value === null) {
        return null;
    }

    const cleanedValue = String(value)
        .replace(/,/g, "")
        .trim();

    if (cleanedValue === "") {
        return null;
    }

    const numberValue = Number(cleanedValue);

    if (Number.isNaN(numberValue)) {
        return null;
    }

    return numberValue;
}

function standardizeCityName(cityName) {
    const cleanedCity = cleanText(cityName);

    if (!cleanedCity) {
        return "";
    }

    return cleanedCity
        .toLowerCase()
        .split(" ")
        .map((word) => {
            return word.charAt(0).toUpperCase() + word.slice(1);
        })
        .join(" ");
}

fs.createReadStream(inputFile)
    .pipe(csv())
    .on("data", (row) => {
        totalRows++;

        const cityName = standardizeCityName(row.City);

        const areaSqKm = cleanNumber(
            row["ABD Area (sq. km)"]
        );

        const populationCount = cleanNumber(
            row["ABD Population"]
        );

        const populationDensity = cleanNumber(
            row["ABD Population Density"]
        );

        if (!cityName) {
            console.log(
                `Dropping row ${totalRows}: city name is missing`
            );

            droppedRows++;
            return;
        }

        if (
            populationCount === null ||
            populationCount < 0
        ) {
            console.log(
                `Dropping row ${totalRows}: invalid population for ${cityName}`
            );

            droppedRows++;
            return;
        }

        if (areaSqKm !== null && areaSqKm <= 0) {
            console.log(
                `Dropping row ${totalRows}: invalid area for ${cityName}`
            );

            droppedRows++;
            return;
        }

        cleanedRows.push({
            city_name: cityName,
            area_sq_km: areaSqKm,
            population_count: Math.round(populationCount),
            population_density: populationDensity,
        });
    })
    .on("end", async () => {
        try {
            const uniqueCities = new Map();

            cleanedRows.forEach((row) => {
                const key = row.city_name.toLowerCase();

                if (!uniqueCities.has(key)) {
                    uniqueCities.set(key, row);
                }
            });

            const finalRows = Array.from(
                uniqueCities.values()
            );

            const duplicateRowsRemoved =
                cleanedRows.length - finalRows.length;

            const csvWriter = createObjectCsvWriter({
                path: outputFile,
                header: [
                    {
                        id: "city_name",
                        title: "city_name",
                    },
                    {
                        id: "area_sq_km",
                        title: "area_sq_km",
                    },
                    {
                        id: "population_count",
                        title: "population_count",
                    },
                    {
                        id: "population_density",
                        title: "population_density",
                    },
                ],
            });

            await csvWriter.writeRecords(finalRows);

            console.log("\n======================================");
            console.log("    POPULATION CLEANING COMPLETE");
            console.log("======================================");

            console.log("Total Rows:", totalRows);
            console.log(
                "Valid Rows Before Deduplication:",
                cleanedRows.length
            );
            console.log(
                "Duplicate Rows Removed:",
                duplicateRowsRemoved
            );
            console.log("Dropped Rows:", droppedRows);
            console.log("Rows Written:", finalRows.length);

            console.log(
                "\nCleaned file saved successfully!"
            );

            console.log("Location:", outputFile);
        } catch (error) {
            console.error(
                "Error writing cleaned CSV:",
                error.message
            );
        }
    })
    .on("error", (error) => {
        console.error(
            "Error reading population CSV:",
            error.message
        );
    });