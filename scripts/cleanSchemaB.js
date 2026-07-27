const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { createObjectCsvWriter } = require("csv-writer");

/*
=========================================================
CLEAN SCHEMA B

Input
Raw Station Pollution CSV

Output
Cleaned Station Pollution CSV

Responsibilities

✓ Validate schema
✓ Clean text values
✓ Validate coordinates
✓ Validate timestamps
✓ Validate pollutants
✓ Validate numeric values
✓ Remove duplicates
✓ Generate rejected records
✓ Generate cleaning logs

=========================================================
*/

const OUTPUT_FOLDER="./cleaned_data";
const REJECT_FOLDER="./rejected_data";
const LOG_FOLDER="./logs";

/*
=========================================================
REQUIRED COLUMNS
=========================================================
*/

const REQUIRED_COLUMNS=[

    "country",
    "state",
    "city",
    "station",
    "last_update",
    "latitude",
    "longitude",
    "pollutant_id",
    "pollutant_min",
    "pollutant_max",
    "pollutant_avg"

];

/*
=========================================================
VALID POLLUTANTS
=========================================================
*/

const VALID_POLLUTANTS=new Set([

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
CREATE FOLDERS
=========================================================
*/

function createFolders(){

    [OUTPUT_FOLDER,REJECT_FOLDER,LOG_FOLDER]

    .forEach(folder=>{

        if(!fs.existsSync(folder)){

            fs.mkdirSync(folder,{recursive:true});

        }

    });

}

/*
=========================================================
LOGGER
=========================================================
*/

let logMessages=[];

function log(message=""){

    console.log(message);

    logMessages.push(message);

}

function saveLog(logFile){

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

function initializeStatistics(){

    return{

        rowsRead:0,

        rowsWritten:0,

        rowsRejected:0,

        duplicateRows:0,

        missingFields:0,

        invalidCoordinates:0,

        invalidDates:0,

        invalidPollutants:0,

        invalidNumbers:0,

        logicalErrors:0,

        rejectedReasons:{},

        startTime:Date.now()

    };

}

function increment(object,key){

    object[key]=(object[key]||0)+1;

}

/*
=========================================================
CLEAN VALUE
=========================================================
*/

function cleanValue(value){

    if(value===undefined || value===null){

        return "";

    }

    value=String(value).trim();

    if(

        value==="" ||

        value.toLowerCase()==="na" ||

        value.toLowerCase()==="null" ||

        value.toLowerCase()==="undefined"

    ){

        return "";

    }

    return value;

}

/*
=========================================================
VALIDATE COORDINATES
=========================================================
*/

function validateCoordinates(latitude,longitude){

    const lat=Number(latitude);

    const lon=Number(longitude);

    if(

        Number.isNaN(lat) ||

        lat<-90 ||

        lat>90

    ){

        return false;

    }

    if(

        Number.isNaN(lon) ||

        lon<-180 ||

        lon>180

    ){

        return false;

    }

    return true;

}

/*
=========================================================
VALIDATE TIMESTAMP
=========================================================
*/

function validateTimestamp(timestamp){

    if(!timestamp){

        return false;

    }

    const date=new Date(timestamp);

    return !Number.isNaN(date.getTime());

}

/*
=========================================================
VALIDATE POLLUTANT
=========================================================
*/

function validatePollutant(pollutant){

    return VALID_POLLUTANTS.has(

        pollutant.toUpperCase()

    );

}

/*
=========================================================
VALIDATE NUMERIC VALUES
=========================================================
*/

function validateNumericValues(min,avg,max){

    const minimum=Number(min);

    const average=Number(avg);

    const maximum=Number(max);

    if(

        Number.isNaN(minimum) ||

        Number.isNaN(average) ||

        Number.isNaN(maximum)

    ){

        return{

            valid:false,

            reason:"Invalid Numeric Values"

        };

    }

    if(

        minimum>average ||

        average>maximum

    ){

        return{

            valid:false,

            reason:"Invalid Reading Order"

        };

    }

    return{

        valid:true,

        minimum,

        average,

        maximum

    };

}
/*
=========================================================
MAIN CLEANING
=========================================================
*/

async function cleanSchemaB(inputFile){

    createFolders();

    logMessages=[];

    const statistics=initializeStatistics();

    const cleanRows=[];

    const rejectedRows=[];

    const duplicateChecker=new Set();

    const agencyFolder=path.basename(path.dirname(inputFile));

    const fileName=path.basename(inputFile,".csv");

    const outputFile=path.join(

        OUTPUT_FOLDER,

        `${agencyFolder}_${fileName}_clean.csv`

    );

    const rejectedFile=path.join(

        REJECT_FOLDER,

        `${agencyFolder}_${fileName}_clean_rejected.csv`

    );

    const logFile=path.join(

        LOG_FOLDER,

        `${agencyFolder}_${fileName}_clean.log`

    );

    log("==================================================");
    log("SCHEMA B CLEANING STARTED");
    log("==================================================");
    log("");

    log(`Input File     : ${inputFile}`);
    log(`Output File    : ${outputFile}`);
    log(`Rejected File  : ${rejectedFile}`);
    log("");

    return new Promise((resolve,reject)=>{

        let schemaValidated=false;

        fs.createReadStream(inputFile)

        .pipe(csv())

        .on("headers",(headers)=>{

            log("Schema Validation");
            log("--------------------------------");

            const missingColumns=REQUIRED_COLUMNS.filter(

                column=>!headers.includes(column)

            );

            if(missingColumns.length>0){

                reject(

                    new Error(

                        `Missing Required Columns : ${missingColumns.join(", ")}`

                    )

                );

                return;

            }

            schemaValidated=true;

            log("Schema Validation Passed");
            log("");

        })

        .on("data",(row)=>{

            if(!schemaValidated){

                return;

            }

            statistics.rowsRead++;

            const cleanedRow={

                country:cleanValue(row.country),

                state:cleanValue(row.state),

                city:cleanValue(row.city),

                station:cleanValue(row.station),

                last_update:cleanValue(row.last_update),

                latitude:cleanValue(row.latitude),

                longitude:cleanValue(row.longitude),

                pollutant_id:cleanValue(row.pollutant_id),

                pollutant_min:cleanValue(row.pollutant_min),

                pollutant_max:cleanValue(row.pollutant_max),

                pollutant_avg:cleanValue(row.pollutant_avg)

            };

            /*
            ------------------------------------
            Mandatory Fields
            ------------------------------------
            */

            if(

                !cleanedRow.state ||

                !cleanedRow.city ||

                !cleanedRow.station ||

                !cleanedRow.last_update ||

                !cleanedRow.pollutant_id

            ){

                statistics.rowsRejected++;

                statistics.missingFields++;

                increment(

                    statistics.rejectedReasons,

                    "Missing Mandatory Fields"

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:"Missing Mandatory Fields",

                    original_record:JSON.stringify(row)

                });

                return;

            }

            /*
            ------------------------------------
            Coordinates
            ------------------------------------
            */

            if(

                !validateCoordinates(

                    cleanedRow.latitude,

                    cleanedRow.longitude

                )

            ){

                statistics.rowsRejected++;

                statistics.invalidCoordinates++;

                increment(

                    statistics.rejectedReasons,

                    "Invalid Coordinates"

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:"Invalid Coordinates",

                    original_record:JSON.stringify(row)

                });

                return;

            }

            /*
            ------------------------------------
            Timestamp
            ------------------------------------
            */

            if(

                !validateTimestamp(

                    cleanedRow.last_update

                )

            ){

                statistics.rowsRejected++;

                statistics.invalidDates++;

                increment(

                    statistics.rejectedReasons,

                    "Invalid Timestamp"

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:"Invalid Timestamp",

                    original_record:JSON.stringify(row)

                });

                return;

            }

            /*
            ------------------------------------
            Pollutant
            ------------------------------------
            */

            if(

                !validatePollutant(

                    cleanedRow.pollutant_id

                )

            ){

                statistics.rowsRejected++;

                statistics.invalidPollutants++;

                increment(

                    statistics.rejectedReasons,

                    "Invalid Pollutant"

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:"Invalid Pollutant",

                    original_record:JSON.stringify(row)

                });

                return;

            }

            /*
            ------------------------------------
            Numeric Validation
            ------------------------------------
            */

            const numericValidation=

                validateNumericValues(

                    cleanedRow.pollutant_min,

                    cleanedRow.pollutant_avg,

                    cleanedRow.pollutant_max

                );

            if(!numericValidation.valid){

                statistics.rowsRejected++;

                if(

                    numericValidation.reason===

                    "Invalid Numeric Values"

                ){

                    statistics.invalidNumbers++;

                }

                else{

                    statistics.logicalErrors++;

                }

                increment(

                    statistics.rejectedReasons,

                    numericValidation.reason

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:numericValidation.reason,

                    original_record:JSON.stringify(row)

                });

                return;

            }

            /*
            ------------------------------------
            Duplicate Detection
            ------------------------------------
            */

            const duplicateKey=[

                cleanedRow.station,

                cleanedRow.last_update,

                cleanedRow.pollutant_id

            ].join("|");

            if(

                duplicateChecker.has(

                    duplicateKey

                )

            ){

                statistics.rowsRejected++;

                statistics.duplicateRows++;

                increment(

                    statistics.rejectedReasons,

                    "Duplicate Record"

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:"Duplicate Record",

                    original_record:JSON.stringify(row)

                });

                return;

            }

            duplicateChecker.add(

                duplicateKey

            );

            cleanRows.push(cleanedRow);

            statistics.rowsWritten++;

        })

                /*
        =================================================
        END OF CSV READING
        =================================================
        */

        .on("end", async () => {

            try {

                /*
                =========================================
                WRITE CLEANED CSV
                =========================================
                */

                const cleanWriter = createObjectCsvWriter({

                    path: outputFile,

                    header: [

                        {
                            id: "country",
                            title: "country"
                        },

                        {
                            id: "state",
                            title: "state"
                        },

                        {
                            id: "city",
                            title: "city"
                        },

                        {
                            id: "station",
                            title: "station"
                        },

                        {
                            id: "last_update",
                            title: "last_update"
                        },

                        {
                            id: "latitude",
                            title: "latitude"
                        },

                        {
                            id: "longitude",
                            title: "longitude"
                        },

                        {
                            id: "pollutant_id",
                            title: "pollutant_id"
                        },

                        {
                            id: "pollutant_min",
                            title: "pollutant_min"
                        },

                        {
                            id: "pollutant_max",
                            title: "pollutant_max"
                        },

                        {
                            id: "pollutant_avg",
                            title: "pollutant_avg"
                        }

                    ]

                });

                await cleanWriter.writeRecords(cleanRows);

                /*
                =========================================
                WRITE REJECTED CSV
                =========================================
                */

                if (rejectedRows.length > 0) {

                    const rejectedWriter = createObjectCsvWriter({

                        path: rejectedFile,

                        header: [

                            {
                                id: "row_number",
                                title: "row_number"
                            },

                            {
                                id: "reason",
                                title: "reason"
                            },

                            {
                                id: "original_record",
                                title: "original_record"
                            }

                        ]

                    });

                    await rejectedWriter.writeRecords(
                        rejectedRows
                    );

                }

                /*
                =========================================
                CLEANING SUMMARY
                =========================================
                */

                log("");
                log("==================================================");
                log("SCHEMA B CLEANING SUMMARY");
                log("==================================================");
                log("");

                log(
                    `Rows Read                : ${statistics.rowsRead}`
                );

                log(
                    `Rows Written             : ${statistics.rowsWritten}`
                );

                log(
                    `Rows Rejected            : ${statistics.rowsRejected}`
                );

                log(
                    `Duplicate Rows           : ${statistics.duplicateRows}`
                );

                log("");

                /*
                =========================================
                VALIDATION STATISTICS
                =========================================
                */

                log("Validation Statistics");
                log("--------------------------------");

                log(
                    `Missing Mandatory Fields : ${statistics.missingFields}`
                );

                log(
                    `Invalid Coordinates      : ${statistics.invalidCoordinates}`
                );

                log(
                    `Invalid Timestamps       : ${statistics.invalidDates}`
                );

                log(
                    `Invalid Pollutants       : ${statistics.invalidPollutants}`
                );

                log(
                    `Invalid Numeric Values   : ${statistics.invalidNumbers}`
                );

                log(
                    `Logical Reading Errors   : ${statistics.logicalErrors}`
                );

                log("");

                /*
                =========================================
                REJECTED REASONS
                =========================================
                */

                log("Rejected Reasons");
                log("--------------------------------");

                const rejectionEntries = Object.entries(
                    statistics.rejectedReasons
                );

                if (rejectionEntries.length === 0) {

                    log("No rows were rejected.");

                } else {

                    rejectionEntries.forEach(
                        ([reason, count]) => {

                            log(`${reason} : ${count}`);

                        }
                    );

                }

                log("");

                /*
                =========================================
                CSV COLUMN MAPPING
                =========================================
                */

                log("CSV Column Mapping");
                log("--------------------------------");

                log("country         -> country");
                log("state           -> state");
                log("city            -> city");
                log("station         -> station");
                log("last_update     -> last_update");
                log("latitude        -> latitude");
                log("longitude       -> longitude");
                log("pollutant_id    -> pollutant_id");
                log("pollutant_min   -> pollutant_min");
                log("pollutant_max   -> pollutant_max");
                log("pollutant_avg   -> pollutant_avg");

                log("");

                /*
                =========================================
                COLUMNS NOT STORED
                =========================================
                */

                log("Columns Not Stored");
                log("--------------------------------");

                log("Year");
                log(
                    "Reason : Derived from last_update when required."
                );
                log("");

                log("Month");
                log(
                    "Reason : Derived from last_update when required."
                );
                log("");

                log("Quarter");
                log(
                    "Reason : Derived from last_update when required."
                );
                log("");

                log("Season");
                log(
                    "Reason : Derived using last_update and season_master."
                );
                log("");

                log("Population Density");
                log(
                    "Reason : Calculated from population and city area when required."
                );
                log("");

                log("Population Category");
                log(
                    "Reason : Derived from population during analysis."
                );
                log("");

                /*
                =========================================
                OUTPUT DETAILS
                =========================================
                */

                const executionTime = (

                    (Date.now() - statistics.startTime) /
                    1000

                ).toFixed(2);

                log("==================================================");
                log("SCHEMA B CLEANING COMPLETED");
                log("==================================================");
                log("");

                log(
                    `Execution Time : ${executionTime} seconds`
                );

                log(`Cleaned File  : ${outputFile}`);

                if (rejectedRows.length > 0) {

                    log(`Rejected File : ${rejectedFile}`);

                } else {

                    log(
                        "Rejected File : Not created because no rows were rejected"
                    );

                }

                log(`Log File      : ${logFile}`);

                /*
                =========================================
                SAVE LOG
                =========================================
                */

                saveLog(logFile);

                /*
                =========================================
                RETURN RESULT
                =========================================
                */

                resolve({

                    cleanFile: outputFile,

                    rejectedFile:
                        rejectedRows.length > 0
                            ? rejectedFile
                            : null,

                    logFile,

                    statistics

                });

            } catch (error) {

                log("");
                log("==================================================");
                log("SCHEMA B CLEANING FAILED");
                log("==================================================");
                log(`Reason : ${error.message}`);

                try {

                    saveLog(logFile);

                } catch (logError) {

                    console.error(
                        "Unable to save failure log:",
                        logError.message
                    );

                }

                reject(error);

            }

        })

        /*
        =================================================
        STREAM ERROR
        =================================================
        */

        .on("error", (error) => {

            log("");
            log("==================================================");
            log("CSV READING FAILED");
            log("==================================================");
            log(`Reason : ${error.message}`);

            try {

                saveLog(logFile);

            } catch (logError) {

                console.error(
                    "Unable to save error log:",
                    logError.message
                );

            }

            reject(error);

        });

    });

}

/*
=========================================================
EXPORT
=========================================================
*/

module.exports = cleanSchemaB;