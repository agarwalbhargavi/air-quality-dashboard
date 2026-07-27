const fs = require("fs");
const path = require("path");

require("dotenv").config();

const config = require("../config/schemaConfig.json");

const createFolders = require("./createFolders");
const logger = require("./logger");
const archiveFile = require("./archiveFile");
const rejectFile = require("./rejectFile");

const validateSchema = require("./validateSchema");

const cleanSchemaA = require("./cleanSchemaA");
const cleanSchemaB = require("./cleanSchemaB");

const transformSchemaA = require("./transformSchemaA");
const transformSchemaB = require("./transformSchemaB");

const importPollution = require("./importPollution");
const importStationReading = require("./importStationReading");

async function processFiles() {

    createFolders();

    logger.info("========================================");
    logger.info("Starting ETL Process...");
    logger.info("========================================");

    for (const source of config.sources) {

        const inputFolder = path.join(
            process.env.DROP_FOLDER,
            source.folder
        );

        logger.info("");
        logger.info("========================================");
        logger.info(`Agency : ${source.agency}`);
        logger.info(`Schema : ${source.schema}`);
        logger.info(`Folder : ${inputFolder}`);

        if (!fs.existsSync(inputFolder)) {

            logger.warning("Folder does not exist.");

            continue;

        }

        const files = fs.readdirSync(inputFolder);

        if (files.length === 0) {

            logger.info("No files found.");

            continue;

        }

        for (const file of files) {

            const fullPath = path.join(inputFolder, file);

            logger.info("----------------------------------------");
            logger.info(`Processing File : ${file}`);

            try {

                /*
                =========================================
                STEP 1 : VALIDATE SCHEMA
                =========================================
                */

                await validateSchema(
                    fullPath,
                    source.schema
                );

                let cleanResult;
                let transformResult;
                let importResult;

                /*
                =========================================
                SCHEMA A
                =========================================
                */

                if (source.schema === "SchemaA") {

                    cleanResult =
                        await cleanSchemaA(fullPath);

                    transformResult =
                        await transformSchemaA(
                            cleanResult.cleanFile
                        );

                    importResult =
                        await importPollution(
                            transformResult.transformedFile
                        );

                }

                /*
                =========================================
                SCHEMA B
                =========================================
                */

                else if (source.schema === "SchemaB") {

                    cleanResult =
                        await cleanSchemaB(fullPath);

                    transformResult =
                        await transformSchemaB(
                            cleanResult.cleanFile
                        );

                    importResult =
                        await importStationReading(
                            transformResult.transformedFile
                        );

                }

                else {

                    logger.warning(
                        `Unsupported Schema : ${source.schema}`
                    );

                    continue;

                }

                /*
                =========================================
                ARCHIVE ORIGINAL FILE
                =========================================
                */

                await archiveFile(
                    fullPath,
                    source.agency
                );

                /*
                =========================================
                SUMMARY
                =========================================
                */

                logger.info("----------------------------------------");
                logger.info("File Processed Successfully");
                logger.info(`Clean File       : ${cleanResult.cleanFile}`);
                logger.info(`Transformed File : ${transformResult.transformedFile}`);
                logger.info(`Rows Inserted    : ${importResult.statistics.rowsInserted}`);

            }

            catch (error) {

                logger.error("----------------------------------------");
                logger.error("Processing Failed");
                logger.error(error.message);

                await rejectFile(
                    fullPath,
                    source.folder
                );

            }

        }

    }

    logger.info("");
    logger.info("========================================");
    logger.info("ETL Process Completed");
    logger.info("========================================");

}

processFiles()
    .then(() => {

        console.log("ETL completed successfully.");

    })
    .catch((error) => {

        console.error("ETL failed.");

        console.error(error);

        process.exit(1);

    });