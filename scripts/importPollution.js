const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const supabase = require("../config/supabaseClient");

/*
=========================================================
IMPORT POLLUTION DATA

Input:
Transformed Schema A CSV

Target table:
pollution_city_day

Responsibilities:

1. Read transformed CSV
2. Convert blank values to null
3. Validate required database fields
4. Insert records in batches
5. Skip database duplicates
6. Log successful and failed imports
=========================================================
*/

const LOG_FOLDER = "./logs";
const REJECT_FOLDER = "./rejected_data";

const BATCH_SIZE = 500;

/*
=========================================================
EXPECTED TRANSFORMED COLUMNS
=========================================================
*/

const REQUIRED_COLUMNS = [
    "city_id",
    "observation_date",
    "pm25",
    "pm10",
    "no",
    "no2",
    "nox",
    "nh3",
    "co",
    "so2",
    "o3",
    "benzene",
    "toluene",
    "xylene",
    "aqi",
    "aqi_bucket"
];

/*
=========================================================
COLUMNS NOT INSERTED
=========================================================
*/

const EXCLUDED_COLUMNS = [
    {
        column: "city",
        reason:
            "City name was replaced with city_id during transformation."
    },
    {
        column: "state",
        reason:
            "State is obtained through city_master and state_master joins."
    },
    {
        column: "year",
        reason:
            "Derived from observation_date during queries."
    },
    {
        column: "month",
        reason:
            "Derived from observation_date during queries."
    },
    {
        column: "quarter",
        reason:
            "Derived from observation_date during queries."
    },
    {
        column: "season",
        reason:
            "Derived by joining the observation month with season_master."
    },
    {
        column: "latitude",
        reason:
            "Coordinates belong in station_master."
    },
    {
        column: "longitude",
        reason:
            "Coordinates belong in station_master."
    }
];

/*
=========================================================
FOLDER CREATION
=========================================================
*/

function createFolders() {
    [LOG_FOLDER, REJECT_FOLDER].forEach((folder) => {
        fs.mkdirSync(folder, {
            recursive: true
        });
    });
}

/*
=========================================================
LOGGER
=========================================================
*/

let logMessages = [];

function log(message = "") {
    console.log(message);
    logMessages.push(message);
}

function saveLog(logFile) {
    fs.writeFileSync(
        logFile,
        logMessages.join("\n"),
        "utf8"
    );
}

/*
=========================================================
STATISTICS
=========================================================
*/

function initializeStatistics() {
    return {
        rowsRead: 0,
        rowsPrepared: 0,
        rowsInserted: 0,
        rowsRejectedBeforeInsert: 0,
        rowsRejectedByDatabase: 0,
        duplicatesSkipped: 0,
        batchesProcessed: 0,
        batchesFailed: 0,

        rejectionReasons: {},
        databaseErrors: {},

        startTime: Date.now()
    };
}

function increment(object, key, amount = 1) {
    object[key] = (object[key] || 0) + amount;
}

/*
=========================================================
VALUE CONVERSION
=========================================================
*/

function toNullableNumber(value) {
    if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
    ) {
        return null;
    }

    const numberValue = Number(value);

    return Number.isFinite(numberValue)
        ? numberValue
        : null;
}

function toNullableText(value) {
    if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
    ) {
        return null;
    }

    return String(value).trim();
}

/*
=========================================================
VALIDATE AND PREPARE DATABASE RECORD
=========================================================
*/

function prepareRecord(row) {
    const reasons = [];

    const cityId = Number(row.city_id);

    if (
        !Number.isInteger(cityId) ||
        cityId <= 0
    ) {
        reasons.push("Invalid city_id");
    }

    const observationDate =
        String(row.observation_date || "").trim();

    if (!observationDate) {
        reasons.push(
            "observation_date is required"
        );
    }

    if (reasons.length > 0) {
        return {
            valid: false,
            reasons
        };
    }

    return {
        valid: true,

        record: {
            city_id: cityId,

            observation_date:
                observationDate,

            pm25:
                toNullableNumber(row.pm25),

            pm10:
                toNullableNumber(row.pm10),

            no_value:
                toNullableNumber(row.no),

            no2:
                toNullableNumber(row.no2),

            nox:
                toNullableNumber(row.nox),

            nh3:
                toNullableNumber(row.nh3),

            co:
                toNullableNumber(row.co),

            so2:
                toNullableNumber(row.so2),

            o3:
                toNullableNumber(row.o3),

            benzene:
                toNullableNumber(row.benzene),

            toluene:
                toNullableNumber(row.toluene),

            xylene:
                toNullableNumber(row.xylene),

            aqi:
                toNullableNumber(row.aqi),

            aqi_bucket:
                toNullableText(
                    row.aqi_bucket
                )
        }
    };
}

/*
=========================================================
READ CSV
=========================================================
*/

function readCsvFile(
    inputFile,
    statistics,
    rejectedRows
) {
    return new Promise((resolve, reject) => {
        const records = [];

        let schemaError = null;
        let headersFound = false;

        fs.createReadStream(inputFile)
            .pipe(csv())

            .on("headers", (headers) => {
                headersFound = true;

                log("INPUT SCHEMA VALIDATION");
                log("-------------------------------------------");

                log(
                    `Columns detected : ${headers.length}`
                );

                log("");

                const missingColumns =
                    REQUIRED_COLUMNS.filter(
                        (column) =>
                            !headers.includes(column)
                    );

                REQUIRED_COLUMNS.forEach(
                    (column) => {
                        if (
                            headers.includes(column)
                        ) {
                            log(`✓ ${column}`);
                        } else {
                            log(
                                `✗ ${column} - Required transformed column is missing`
                            );
                        }
                    }
                );

                if (
                    missingColumns.length > 0
                ) {
                    schemaError = new Error(
                        `Missing required columns: ${missingColumns.join(", ")}`
                    );
                } else {
                    log("");
                    log(
                        "Schema validation passed."
                    );
                }
            })

            .on("data", (row) => {
                if (schemaError) {
                    return;
                }

                statistics.rowsRead++;

                const result =
                    prepareRecord(row);

                if (!result.valid) {
                    statistics
                        .rowsRejectedBeforeInsert++;

                    result.reasons.forEach(
                        (reason) => {
                            increment(
                                statistics.rejectionReasons,
                                reason
                            );
                        }
                    );

                    rejectedRows.push({
                        row_number:
                            statistics.rowsRead + 1,

                        city_id:
                            row.city_id || "",

                        observation_date:
                            row.observation_date ||
                            "",

                        reason:
                            result.reasons.join(
                                " | "
                            ),

                        stage:
                            "Pre-insert validation",

                        original_record:
                            JSON.stringify(row)
                    });

                    return;
                }

                records.push(
                    result.record
                );

                statistics.rowsPrepared++;
            })

            .on("end", () => {
                if (!headersFound) {
                    reject(
                        new Error(
                            "CSV headers could not be read."
                        )
                    );

                    return;
                }

                if (schemaError) {
                    reject(schemaError);
                    return;
                }

                resolve(records);
            })

            .on("error", reject);
    });
}

/*
=========================================================
INSERT ONE BATCH

upsert is used to avoid failing the complete import when
the same city-date record already exists.

The database must have a unique constraint on:

city_id + observation_date
=========================================================
*/

async function insertBatch(
    batch,
    batchNumber,
    statistics,
    rejectedRows
) {
    const { data, error } = await supabase
        .from("pollution_city_day")
        .upsert(batch, {
            onConflict:
                "city_id,observation_date",

            ignoreDuplicates: true
        })
        .select(
            "city_id,observation_date"
        );

    statistics.batchesProcessed++;

    if (error) {
        statistics.batchesFailed++;
        statistics.rowsRejectedByDatabase +=
            batch.length;

        increment(
            statistics.databaseErrors,
            error.message,
            batch.length
        );

        batch.forEach((record) => {
            rejectedRows.push({
                row_number: "",
                city_id:
                    record.city_id,
                observation_date:
                    record.observation_date,
                reason:
                    error.message,
                stage:
                    `Database insert batch ${batchNumber}`,
                original_record:
                    JSON.stringify(record)
            });
        });

        log(
            `✗ Batch ${batchNumber} failed: ${error.message}`
        );

        return;
    }

    const insertedCount =
        data?.length || 0;

    const skippedCount =
        batch.length - insertedCount;

    statistics.rowsInserted +=
        insertedCount;

    statistics.duplicatesSkipped +=
        skippedCount;

    log(
        `✓ Batch ${batchNumber}: ${insertedCount} inserted, ${skippedCount} duplicates skipped`
    );
}

/*
=========================================================
WRITE REJECTED RECORDS
=========================================================
*/

async function writeRejectedFile(
    rejectedRows,
    rejectedFile
) {
    if (rejectedRows.length === 0) {
        return;
    }

    const {
        createObjectCsvWriter
    } = require("csv-writer");

    const writer =
        createObjectCsvWriter({
            path: rejectedFile,

            header: [
                {
                    id: "row_number",
                    title: "row_number"
                },
                {
                    id: "city_id",
                    title: "city_id"
                },
                {
                    id: "observation_date",
                    title:
                        "observation_date"
                },
                {
                    id: "reason",
                    title: "reason"
                },
                {
                    id: "stage",
                    title: "stage"
                },
                {
                    id: "original_record",
                    title:
                        "original_record"
                }
            ]
        });

    await writer.writeRecords(
        rejectedRows
    );
}

/*
=========================================================
MAIN IMPORT FUNCTION
=========================================================
*/

async function importPollution(inputFile) {
    createFolders();
    logMessages = [];

    const statistics =
        initializeStatistics();

    const rejectedRows = [];

    const inputFileName =
        path.basename(inputFile, ".csv");

    const logFile = path.join(
        LOG_FOLDER,
        `${inputFileName}_import.log`
    );

    const rejectedFile = path.join(
        REJECT_FOLDER,
        `${inputFileName}_import_rejected.csv`
    );

    log("==================================================");
    log("POLLUTION IMPORT STARTED");
    log("==================================================");
    log("");
    log(`Input file    : ${inputFile}`);
    log(
        "Target table  : pollution_city_day"
    );
    log(`Batch size    : ${BATCH_SIZE}`);
    log(`Log file      : ${logFile}`);
    log("");

    try {
        const records = await readCsvFile(
            inputFile,
            statistics,
            rejectedRows
        );

        log("");
        log("IMPORT PROCESS");
        log("-------------------------------------------");
        log(
            `Rows prepared for import: ${records.length}`
        );
        log("");

        let batchNumber = 0;

        for (
            let index = 0;
            index < records.length;
            index += BATCH_SIZE
        ) {
            batchNumber++;

            const batch = records.slice(
                index,
                index + BATCH_SIZE
            );

            await insertBatch(
                batch,
                batchNumber,
                statistics,
                rejectedRows
            );
        }

        await writeRejectedFile(
            rejectedRows,
            rejectedFile
        );

        log("");
        log("==================================================");
        log("IMPORT SUMMARY");
        log("==================================================");

        log(
            `Rows read                   : ${statistics.rowsRead}`
        );

        log(
            `Rows prepared               : ${statistics.rowsPrepared}`
        );

        log(
            `Rows inserted               : ${statistics.rowsInserted}`
        );

        log(
            `Duplicates skipped          : ${statistics.duplicatesSkipped}`
        );

        log(
            `Pre-insert rejected rows    : ${statistics.rowsRejectedBeforeInsert}`
        );

        log(
            `Database rejected rows      : ${statistics.rowsRejectedByDatabase}`
        );

        log(
            `Batches processed           : ${statistics.batchesProcessed}`
        );

        log(
            `Batches failed              : ${statistics.batchesFailed}`
        );

        log("");
        log("PRE-INSERT REJECTION REASONS");
        log("-------------------------------------------");

        if (
            Object.keys(
                statistics.rejectionReasons
            ).length === 0
        ) {
            log(
                "No rows failed pre-insert validation."
            );
        } else {
            Object.entries(
                statistics.rejectionReasons
            ).forEach(
                ([reason, count]) => {
                    log(
                        `${reason.padEnd(45)} : ${count}`
                    );
                }
            );
        }

        log("");
        log("DATABASE ERRORS");
        log("-------------------------------------------");

        if (
            Object.keys(
                statistics.databaseErrors
            ).length === 0
        ) {
            log(
                "No database insertion errors."
            );
        } else {
            Object.entries(
                statistics.databaseErrors
            ).forEach(
                ([error, count]) => {
                    log(
                        `${error} : ${count} affected rows`
                    );
                }
            );
        }

        log("");
        log("COLUMNS INSERTED");
        log("-------------------------------------------");

        REQUIRED_COLUMNS.forEach(
            (column) =>
                log(`✓ ${column}`)
        );

        log("");
        log("COLUMNS NOT INSERTED AND REASONS");
        log("-------------------------------------------");

        EXCLUDED_COLUMNS.forEach(
            ({ column, reason }) => {
                log(`Column : ${column}`);
                log(`Reason : ${reason}`);
                log("");
            }
        );

        const executionTime = (
            (Date.now() -
                statistics.startTime) /
            1000
        ).toFixed(2);

        log("==================================================");
        log("IMPORT COMPLETED");
        log("==================================================");
        log(
            `Execution time : ${executionTime} seconds`
        );

        if (rejectedRows.length > 0) {
            log(
                `Rejected file : ${rejectedFile}`
            );
        } else {
            log(
                "Rejected file : Not created because no rows were rejected"
            );
        }

        log(`Log file      : ${logFile}`);

        saveLog(logFile);

        return {
            table:
                "pollution_city_day",

            logFile,

            rejectedFile:
                rejectedRows.length > 0
                    ? rejectedFile
                    : null,

            statistics
        };
    } catch (error) {
        log("");
        log("==================================================");
        log("IMPORT FAILED");
        log("==================================================");
        log(`Reason: ${error.message}`);

        try {
            saveLog(logFile);
        } catch (logError) {
            console.error(
                "Could not save failure log:",
                logError.message
            );
        }

        throw error;
    }
}

module.exports = importPollution;