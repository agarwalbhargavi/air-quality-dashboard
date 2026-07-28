const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { createObjectCsvWriter } = require("csv-writer");

const supabase = require("../config/supabaseClient");

/*
=========================================================
IMPORT STATION POLLUTION READINGS

Input:
Transformed Schema B CSV

Target table:
pollution_station_reading

Responsibilities:

✓ Validate transformed CSV schema
✓ Convert CSV values into database-ready values
✓ Validate mandatory fields
✓ Insert readings in batches
✓ Skip duplicate readings
✓ Generate rejected-record CSV
✓ Generate import logs
=========================================================
*/

const LOG_FOLDER = "./logs";
const REJECT_FOLDER = "./rejected_data";

const BATCH_SIZE = 500;

/*
=========================================================
REQUIRED COLUMNS
=========================================================
*/

const REQUIRED_COLUMNS = [
    "station_id",
    "reading_timestamp",
    "pollutant_id",
    "pollutant_min",
    "pollutant_avg",
    "pollutant_max"
];

/*
=========================================================
VALID POLLUTANTS
=========================================================
*/

const VALID_POLLUTANTS = new Set([
    "PM2.5",
    "PM10",
    "NO",
    "NO2",
    "NOX",
    "NH3",
    "CO",
    "SO2",
    "OZONE"
]);

/*
=========================================================
CREATE REQUIRED FOLDERS
=========================================================
*/

function createFolders() {

    [LOG_FOLDER, REJECT_FOLDER].forEach((folder) => {

        if (!fs.existsSync(folder)) {

            fs.mkdirSync(folder, {
                recursive: true
            });

        }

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
CLEAN TEXT VALUE
=========================================================
*/

function cleanText(value) {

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
CONVERT NUMBER

Blank values become null.

Invalid non-empty values are rejected separately.
=========================================================
*/

function convertNumber(value) {

    if (
        value === undefined ||
        value === null ||
        String(value).trim() === ""
    ) {

        return {
            valid: true,
            value: null
        };

    }

    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {

        return {
            valid: false,
            value: null
        };

    }

    return {
        valid: true,
        value: numericValue
    };

}

/*
=========================================================
VALIDATE TIMESTAMP
=========================================================
*/

function isValidTimestamp(value) {

    if (!value) {

        return false;

    }

    const timestamp = new Date(value);

    return !Number.isNaN(
        timestamp.getTime()
    );

}

/*
=========================================================
PREPARE DATABASE RECORD
=========================================================
*/

function prepareRecord(row) {

    const reasons = [];

    /*
    -----------------------------------------------------
    STATION ID
    -----------------------------------------------------
    */

    const stationId = Number(row.station_id);

    if (
        !Number.isInteger(stationId) ||
        stationId <= 0
    ) {

        reasons.push("Invalid station_id");

    }

    /*
    -----------------------------------------------------
    TIMESTAMP
    -----------------------------------------------------
    */

    const readingTimestamp = cleanText(
        row.reading_timestamp
    );

    if (!readingTimestamp) {

        reasons.push(
            "reading_timestamp is required"
        );

    } else if (
        !isValidTimestamp(readingTimestamp)
    ) {

        reasons.push(
            "Invalid reading_timestamp"
        );

    }

    /*
    -----------------------------------------------------
    POLLUTANT
    -----------------------------------------------------
    */

    const pollutantId = cleanText(
        row.pollutant_id
    );

    if (!pollutantId) {

        reasons.push(
            "pollutant_id is required"
        );

    } else if (
        !VALID_POLLUTANTS.has(
            pollutantId.toUpperCase()
        )
    ) {

        reasons.push(
            "Invalid pollutant_id"
        );

    }

    /*
    -----------------------------------------------------
    NUMERIC POLLUTANT VALUES
    -----------------------------------------------------
    */

    const minimum = convertNumber(
        row.pollutant_min
    );

    const average = convertNumber(
        row.pollutant_avg
    );

    const maximum = convertNumber(
        row.pollutant_max
    );

    if (!minimum.valid) {

        reasons.push(
            "Invalid pollutant_min"
        );

    }

    if (!average.valid) {

        reasons.push(
            "Invalid pollutant_avg"
        );

    }

    if (!maximum.valid) {

        reasons.push(
            "Invalid pollutant_max"
        );

    }

    /*
    -----------------------------------------------------
    LOGICAL READING VALIDATION
    -----------------------------------------------------
    */

    if (
        minimum.valid &&
        average.valid &&
        maximum.valid &&
        minimum.value !== null &&
        average.value !== null &&
        maximum.value !== null
    ) {

        if (
            minimum.value > average.value ||
            average.value > maximum.value
        ) {

            reasons.push(
                "Invalid reading order: min must be <= avg <= max"
            );

        }

    }

    /*
    -----------------------------------------------------
    REJECT INVALID RECORD
    -----------------------------------------------------
    */

    if (reasons.length > 0) {

        return {

            valid: false,

            reasons

        };

    }

    /*
    -----------------------------------------------------
    DATABASE-READY RECORD
    -----------------------------------------------------
    */

    return {

        valid: true,

        record: {

            station_id: stationId,

            reading_timestamp:
                readingTimestamp,

            pollutant_id:
                pollutantId.toUpperCase(),

            pollutant_min:
                minimum.value,

            pollutant_avg:
                average.value,

            pollutant_max:
                maximum.value

        }

    };

}
/*
=========================================================
READ TRANSFORMED CSV
=========================================================
*/

function readCsvFile(

    inputFile,
    statistics,
    rejectedRows

){

    return new Promise((resolve,reject)=>{

        const records=[];

        let schemaError=null;

        let headersValidated=false;

        fs.createReadStream(inputFile)

        .pipe(csv())

        .on("headers",(headers)=>{

            log("Schema Validation");
            log("--------------------------------");

            const missingColumns=

                REQUIRED_COLUMNS.filter(

                    column=>!headers.includes(column)

                );

            if(missingColumns.length>0){

                schemaError=new Error(

                    `Missing Required Columns : ${missingColumns.join(", ")}`

                );

                return;

            }

            headersValidated=true;

            log("Schema Validation Passed");
            log("");

        })

        .on("data",(row)=>{

            if(schemaError){

                return;

            }

            statistics.rowsRead++;

            const result=

                prepareRecord(row);

            if(!result.valid){

                statistics.rowsRejectedBeforeInsert++;

                result.reasons.forEach(reason=>{

                    increment(

                        statistics.rejectionReasons,

                        reason

                    );

                });

                rejectedRows.push({

                    row_number:

                        statistics.rowsRead,

                    station_id:

                        row.station_id,

                    reading_timestamp:

                        row.reading_timestamp,

                    pollutant_id:

                        row.pollutant_id,

                    reason:

                        result.reasons.join(" | "),

                    stage:

                        "Pre-Insert Validation",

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

        .on("end",()=>{

            if(schemaError){

                reject(schemaError);

                return;

            }

            if(!headersValidated){

                reject(

                    new Error(

                        "Unable to validate CSV schema."

                    )

                );

                return;

            }

            resolve(records);

        })

        .on("error",reject);

    });

}

/*
=========================================================
INSERT ONE BATCH
=========================================================
*/

async function insertBatch(

    batch,
    batchNumber,
    statistics,
    rejectedRows

){

    const {data,error}=await supabase

        .from("pollution_station_reading")

        .upsert(

            batch,

            {

                onConflict:

                    "station_id,reading_timestamp,pollutant_id",

                ignoreDuplicates:true

            }

        )

        .select(

            "station_id,reading_timestamp,pollutant_id"

        );

    statistics.batchesProcessed++;

    if(error){

        statistics.batchesFailed++;

        statistics.rowsRejectedByDatabase+=

            batch.length;

        increment(

            statistics.databaseErrors,

            error.message,

            batch.length

        );

        batch.forEach(record=>{

            rejectedRows.push({

                row_number:"",

                station_id:

                    record.station_id,

                reading_timestamp:

                    record.reading_timestamp,

                pollutant_id:

                    record.pollutant_id,

                reason:

                    error.message,

                stage:

                    `Database Batch ${batchNumber}`,

                original_record:

                    JSON.stringify(record)

            });

        });

        log(

            `Batch ${batchNumber} Failed : ${error.message}`

        );

        return;

    }

    const inserted=

        data?.length || 0;

    const duplicates=

        batch.length-inserted;

    statistics.rowsInserted+=

        inserted;

    statistics.duplicatesSkipped+=

        duplicates;

    log(

        `Batch ${batchNumber} : ${inserted} inserted, ${duplicates} duplicates skipped`

    );

}

/*
=========================================================
WRITE REJECTED CSV
=========================================================
*/

async function writeRejectedFile(

    rejectedRows,

    rejectedFile

){

    if(rejectedRows.length===0){

        return;

    }

    const writer=createObjectCsvWriter({

        path:rejectedFile,

        header:[

            {

                id:"row_number",

                title:"row_number"

            },

            {

                id:"station_id",

                title:"station_id"

            },

            {

                id:"reading_timestamp",

                title:"reading_timestamp"

            },

            {

                id:"pollutant_id",

                title:"pollutant_id"

            },

            {

                id:"reason",

                title:"reason"

            },

            {

                id:"stage",

                title:"stage"

            },

            {

                id:"original_record",

                title:"original_record"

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

async function importStationReading(inputFile){

    createFolders();

    logMessages=[];

    const statistics=

        initializeStatistics();

    const rejectedRows=[];

    const fileName=

        path.basename(

            inputFile,

            ".csv"

        );

    const logFile=path.join(

        LOG_FOLDER,

        `${fileName}_import.log`

    );

    const rejectedFile=path.join(

        REJECT_FOLDER,

        `${fileName}_import_rejected.csv`

    );

    log("==================================================");
    log("IMPORT STATION READINGS");
    log("==================================================");
    log("");

    log(`Input File : ${inputFile}`);
    log(`Target Table : pollution_station_reading`);
    log(`Batch Size : ${BATCH_SIZE}`);
    log("");

    const records=

        await readCsvFile(

            inputFile,

            statistics,

            rejectedRows

        );

    let batchNumber=0;

    for(

        let index=0;

        index<records.length;

        index+=BATCH_SIZE

    ){

        batchNumber++;

        const batch=

            records.slice(

                index,

                index+BATCH_SIZE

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
        /*
    =========================================================
    IMPORT SUMMARY
    =========================================================
    */

    log("");
    log("==================================================");
    log("IMPORT SUMMARY");
    log("==================================================");
    log("");

    log(`Rows Read                    : ${statistics.rowsRead}`);
    log(`Rows Prepared                : ${statistics.rowsPrepared}`);
    log(`Rows Inserted                : ${statistics.rowsInserted}`);
    log(`Duplicate Rows Skipped       : ${statistics.duplicatesSkipped}`);
    log(`Pre-Insert Rejections        : ${statistics.rowsRejectedBeforeInsert}`);
    log(`Database Rejections          : ${statistics.rowsRejectedByDatabase}`);
    log(`Batches Processed            : ${statistics.batchesProcessed}`);
    log(`Batches Failed               : ${statistics.batchesFailed}`);

    log("");

    /*
    =========================================================
    PRE-INSERT REJECTION SUMMARY
    =========================================================
    */

    log("Pre-Insert Rejection Reasons");
    log("--------------------------------");

    if(Object.keys(statistics.rejectionReasons).length===0){

        log("No validation failures.");

    }

    else{

        Object.entries(

            statistics.rejectionReasons

        )

        .forEach(([reason,count])=>{

            log(`${reason} : ${count}`);

        });

    }

    log("");

    /*
    =========================================================
    DATABASE ERRORS
    =========================================================
    */

    log("Database Errors");
    log("--------------------------------");

    if(Object.keys(statistics.databaseErrors).length===0){

        log("No database errors.");

    }

    else{

        Object.entries(

            statistics.databaseErrors

        )

        .forEach(([reason,count])=>{

            log(`${reason} : ${count}`);

        });

    }

    log("");

    /*
    =========================================================
    DATABASE MAPPING
    =========================================================
    */

    log("Database Mapping");
    log("--------------------------------");

    log("station_id         -> station_id");
    log("reading_timestamp  -> reading_timestamp");
    log("pollutant_id       -> pollutant_id");
    log("pollutant_min      -> pollutant_min");
    log("pollutant_avg      -> pollutant_avg");
    log("pollutant_max      -> pollutant_max");

    log("");

    /*
    =========================================================
    COLUMNS NOT STORED
    =========================================================
    */

    log("Columns Not Stored");
    log("--------------------------------");

    log("station_name");
    log("Reason : Already represented using station_id.");
    log("");

    log("city");
    log("Reason : Available through station_master.");
    log("");

    log("state");
    log("Reason : Available through city_master.");
    log("");

    log("latitude");
    log("Reason : Stored in station_master.");
    log("");

    log("longitude");
    log("Reason : Stored in station_master.");
    log("");

    log("country");
    log("Reason : Available through state hierarchy.");
    log("");

    /*
    =========================================================
    EXECUTION DETAILS
    =========================================================
    */

    const executionTime=((Date.now()-statistics.startTime)/1000).toFixed(2);

    log("==================================================");
    log("IMPORT COMPLETED");
    log("==================================================");
    log("");

    log(`Execution Time : ${executionTime} seconds`);

    if(rejectedRows.length>0){

        log(`Rejected File : ${rejectedFile}`);

    }

    else{

        log("Rejected File : Not Created");

    }

    log(`Log File : ${logFile}`);

    saveLog(logFile);

    return{

        table:"pollution_station_reading",

        rejectedFile:

            rejectedRows.length>0

            ? rejectedFile

            : null,

        logFile,

        statistics

    };

}

/*
=========================================================
EXPORT
=========================================================
*/

module.exports=importStationReading;