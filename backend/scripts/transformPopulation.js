const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { createObjectCsvWriter } = require("csv-writer");

const inputFile = "./cleaned_data/population_clean.csv";
const outputDirectory = "./transformed_data";
const outputFile = path.join(
    outputDirectory,
    "population_transformed.csv"
);

if (!fs.existsSync(outputDirectory)) {
    fs.mkdirSync(outputDirectory, { recursive: true });
}

const transformedRows = [];

fs.createReadStream(inputFile)
    .pipe(csv())
    .on("data", (row) => {

        transformedRows.push({
            city_name: row.city_name,
            population_year: 2011,
            population_count: Number(row.population_count),
            area_sq_km:
                row.area_sq_km === ""
                    ? null
                    : Number(row.area_sq_km),
        });

    })
    .on("end", async () => {

        try {

            const csvWriter = createObjectCsvWriter({
                path: outputFile,
                header: [
                    {
                        id: "city_name",
                        title: "city_name",
                    },
                    {
                        id: "population_year",
                        title: "population_year",
                    },
                    {
                        id: "population_count",
                        title: "population_count",
                    },
                    {
                        id: "area_sq_km",
                        title: "area_sq_km",
                    },
                ],
            });

            await csvWriter.writeRecords(transformedRows);

            console.log("\n======================================");
            console.log(" POPULATION TRANSFORMATION COMPLETE");
            console.log("======================================");

            console.log("Rows Processed:", transformedRows.length);

            console.log("\nTransformed file saved successfully!");
            console.log("Location:", outputFile);

        } catch (error) {

            console.error(
                "Error writing transformed CSV:",
                error.message
            );

        }

    })
    .on("error", (error) => {

        console.error(
            "Error reading cleaned CSV:",
            error.message
        );

    });