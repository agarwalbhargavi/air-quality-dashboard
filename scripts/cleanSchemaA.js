const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { createObjectCsvWriter } = require("csv-writer");

/*
=========================================================
SCHEMA A CLEANING SCRIPT
Dataset :
City-Day Pollution Dataset

Responsibilities
1. Remove unwanted spaces
2. Handle missing values
3. Validate numeric columns
4. Validate dates
5. Remove duplicates
6. Create rejected records
7. Generate audit logs
=========================================================
*/

const OUTPUT_FOLDER = "./cleaned_data";
const REJECT_FOLDER = "./rejected_data";
const LOG_FOLDER = "./logs";

/*
---------------------------------------------------------
Create folders if they do not exist
---------------------------------------------------------
*/

function createFolders() {

    [OUTPUT_FOLDER, REJECT_FOLDER, LOG_FOLDER].forEach(folder => {

        if (!fs.existsSync(folder)) {

            fs.mkdirSync(folder);

        }

    });

}

/*
---------------------------------------------------------
Execution Logger

Everything printed on screen will also be written
inside a log file.
---------------------------------------------------------
*/

let logMessages = [];

function log(message = "") {

    console.log(message);

    logMessages.push(message);

}

/*
---------------------------------------------------------
Write log file
---------------------------------------------------------
*/

function saveLog(logFile) {

    fs.writeFileSync(

        logFile,

        logMessages.join("\n"),

        "utf8"

    );

}

/*
---------------------------------------------------------
Statistics Object

Every validation updates these values.
---------------------------------------------------------
*/

function initializeStatistics() {

    return {

        rowsRead: 0,

        validRows: 0,

        rejectedRows: 0,

        duplicateRows: 0,

        startTime: Date.now(),

        missingValues: {},

        invalidNumericValues: {},

        negativeValues: {},

        rejectedReasons: {},

        duplicateKeys: []

    };

}

/*
---------------------------------------------------------
Increment helper
---------------------------------------------------------
*/

function increment(counterObject, key) {

    counterObject[key] = (counterObject[key] || 0) + 1;

}

/*
---------------------------------------------------------
Missing value cleaner
---------------------------------------------------------
*/

function cleanValue(value) {

    if (value === undefined || value === null)
        return "";

    value = String(value).trim();

    const invalidValues = [

        "",

        "na",

        "n/a",

        "null",

        "undefined",

        "-"

    ];

    if (invalidValues.includes(value.toLowerCase()))
        return "";

    return value;

}

/*
---------------------------------------------------------
City Cleaner

Example

" New   Delhi "

↓

"New Delhi"
---------------------------------------------------------
*/

function cleanCity(city) {

    return cleanValue(city)

        .replace(/\s+/g, " ");

}

/*
---------------------------------------------------------
Validate Date

Accept only valid calendar dates.

Return

{

    valid:true,

    value:"2024-06-15"

}

or

{

    valid:false,

    reason:"Invalid Date"

}
---------------------------------------------------------
*/

function validateDate(date) {

    date = cleanValue(date);

    if (date === "") {

        return {

            valid: false,

            reason: "Date Missing"

        };

    }

    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) {

        return {

            valid: false,

            reason: "Invalid Date"

        };

    }

    return {

        valid: true,

        value: parsedDate.toISOString().slice(0,10)

    };

}

/*
---------------------------------------------------------
Validate Numeric Column

Rules

Blank

✓ Allowed

Negative

✗ Reject

Text

✗ Reject
---------------------------------------------------------
*/

function validateNumeric(value,columnName) {

    value = cleanValue(value);

    if(value===""){

        return{

            valid:true,

            value:"",

            missing:true

        };

    }

    const number = Number(value);

    if(Number.isNaN(number)){

        return{

            valid:false,

            reason:`${columnName} contains text`

        };

    }

    if(number<0){

        return{

            valid:false,

            reason:`${columnName} cannot be negative`

        };

    }

    return{

        valid:true,

        value:number,

        missing:false

    };

}

/*
---------------------------------------------------------
Expected Columns

Used for schema validation
---------------------------------------------------------
*/

const REQUIRED_COLUMNS=[

    "City",

    "Date",

    "PM2.5",

    "PM10",

    "NO",

    "NO2",

    "NOx",

    "NH3",

    "CO",

    "SO2",

    "O3",

    "Benzene",

    "Toluene",

    "Xylene",

    "AQI",

    "AQI_Bucket"

];

/*
---------------------------------------------------------
Columns NOT stored in database

These are derived later.

Will be printed in final logs.
---------------------------------------------------------
*/

const DERIVED_COLUMNS=[

    {

        column:"Year",

        reason:"Derived from observation_date"

    },

    {

        column:"Month",

        reason:"Derived from observation_date"

    },

    {

        column:"Quarter",

        reason:"Derived from observation_date"

    },

    {

        column:"Season",

        reason:"Derived using season_master"

    },

    {

        column:"Density",

        reason:"Calculated using Population / Area"

    },

    {

        column:"Population Category",

        reason:"Derived during reporting"

    }

];

/*
=========================================================
MAIN CLEANING FUNCTION
=========================================================
*/

async function cleanSchemaA(inputFile){

    return new Promise((resolve,reject)=>{

        createFolders();

        const statistics = initializeStatistics();

        const validRows = [];

        const rejectedRows = [];

        const duplicateChecker = new Set();

        const agencyFolder = path.basename(path.dirname(inputFile));

        const fileName = path.basename(inputFile, ".csv");

        const outputFile = path.join(
            OUTPUT_FOLDER,
            `${agencyFolder}_${fileName}_clean.csv`
        );

        const rejectedFile = path.join(
            REJECT_FOLDER,
            `${agencyFolder}_${fileName}_rejected.csv`
        );

        const logFile = path.join(
            LOG_FOLDER,
            `${agencyFolder}_${fileName}.log`
        );

        let schemaValidated = false;

        log("==================================================");
        log("SCHEMA A CLEANING STARTED");
        log("==================================================");
        log("");
        log(`Input File : ${inputFile}`);
        log(`Output File : ${outputFile}`);
        log(`Rejected File : ${rejectedFile}`);
        log("");

        fs.createReadStream(inputFile)

        .pipe(csv())

        .on("headers",(headers)=>{

            schemaValidated = true;

            log("Detected Columns");
            log("-------------------------------------------");

            headers.forEach(column=>log(column));

            log("");

            log("Schema Validation");
            log("-------------------------------------------");

            const missingColumns=[];

            REQUIRED_COLUMNS.forEach(column=>{

                if(headers.includes(column)){

                    log(`✓ ${column}`);

                }

                else{

                    log(`✗ ${column}`);

                    missingColumns.push(column);

                }

            });

            if(missingColumns.length>0){

                log("");
                log("Schema Validation Failed");
                log("-------------------------------------------");

                missingColumns.forEach(column=>{

                    log(`Missing : ${column}`);

                });

                saveLog(logFile);

                reject(
                    new Error(
                        "Required columns missing."
                    )
                );

            }

            else{

                log("");
                log("Schema Validation Passed");
                log("");

            }

        })

        .on("data",(row)=>{

            statistics.rowsRead++;

            const rejectionReasons=[];

            const cleanedRow={};

            /*
            ---------------------------------------
            CITY
            ---------------------------------------
            */

            cleanedRow.city = cleanCity(row.City);

            if(cleanedRow.city===""){

                rejectionReasons.push("City Missing");

                increment(statistics.rejectedReasons,"City Missing");

            }

            /*
            ---------------------------------------
            DATE
            ---------------------------------------
            */

            const dateResult = validateDate(row.Date);

            if(!dateResult.valid){

                rejectionReasons.push(dateResult.reason);

                increment(statistics.rejectedReasons,dateResult.reason);

            }

            else{

                cleanedRow.observation_date = dateResult.value;

            }

            /*
            ---------------------------------------
            POLLUTANT COLUMNS
            ---------------------------------------
            */

            const pollutantColumns=[

                ["PM2.5","pm25"],

                ["PM10","pm10"],

                ["NO","no"],

                ["NO2","no2"],

                ["NOx","nox"],

                ["NH3","nh3"],

                ["CO","co"],

                ["SO2","so2"],

                ["O3","o3"],

                ["Benzene","benzene"],

                ["Toluene","toluene"],

                ["Xylene","xylene"],

                ["AQI","aqi"]

            ];

            pollutantColumns.forEach(([csvColumn,newColumn])=>{

                const result = validateNumeric(

                    row[csvColumn],

                    csvColumn

                );

                if(!result.valid){

                    rejectionReasons.push(result.reason);

                    increment(

                        statistics.invalidNumericValues,

                        csvColumn

                    );

                    increment(

                        statistics.rejectedReasons,

                        result.reason

                    );

                }

                else{

                    cleanedRow[newColumn]=result.value;

                    if(result.missing){

                        increment(

                            statistics.missingValues,

                            csvColumn

                        );

                    }

                }

            });

            /*
            ---------------------------------------
            AQI BUCKET
            ---------------------------------------
            */

            cleanedRow.aqi_bucket = cleanValue(row.AQI_Bucket);

            /*
            ---------------------------------------
            STOP IF VALIDATION FAILED
            ---------------------------------------
            */

            if(rejectionReasons.length>0){

                statistics.rejectedRows++;

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    city:row.City,

                    date:row.Date,

                    reason:rejectionReasons.join(" | "),

                    original_record:JSON.stringify(row)

                });

                return;

            }

            /*
            ---------------------------------------
            DUPLICATE CHECK

            Unique Record

            City + Observation Date
            ---------------------------------------
            */

            const duplicateKey=

                cleanedRow.city.toLowerCase()

                +"|"+

                cleanedRow.observation_date;

            if(duplicateChecker.has(duplicateKey)){

                statistics.duplicateRows++;

                statistics.rejectedRows++;

                statistics.duplicateKeys.push(duplicateKey);

                increment(

                    statistics.rejectedReasons,

                    "Duplicate Record"

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    city:cleanedRow.city,

                    date:cleanedRow.observation_date,

                    reason:"Duplicate Record",

                    original_record:JSON.stringify(row)

                });

                return;

            }

            duplicateChecker.add(duplicateKey);

            /*
            ---------------------------------------
            KEEP VALID ROW
            ---------------------------------------
            */

            statistics.validRows++;

            validRows.push(cleanedRow);

        })

                .on("end", async () => {

            try {

                /*
                ---------------------------------------------------------
                Write Clean CSV
                ---------------------------------------------------------
                */

                const cleanWriter = createObjectCsvWriter({

                    path: outputFile,

                    header: [

                        { id: "city", title: "city" },
                        { id: "observation_date", title: "observation_date" },
                        { id: "pm25", title: "pm25" },
                        { id: "pm10", title: "pm10" },
                        { id: "no", title: "no" },
                        { id: "no2", title: "no2" },
                        { id: "nox", title: "nox" },
                        { id: "nh3", title: "nh3" },
                        { id: "co", title: "co" },
                        { id: "so2", title: "so2" },
                        { id: "o3", title: "o3" },
                        { id: "benzene", title: "benzene" },
                        { id: "toluene", title: "toluene" },
                        { id: "xylene", title: "xylene" },
                        { id: "aqi", title: "aqi" },
                        { id: "aqi_bucket", title: "aqi_bucket" }

                    ]

                });

                await cleanWriter.writeRecords(validRows);

                /*
                ---------------------------------------------------------
                Write Rejected CSV
                ---------------------------------------------------------
                */

                if (rejectedRows.length > 0) {

                    const rejectedWriter = createObjectCsvWriter({

                        path: rejectedFile,

                        header: [

                            { id: "row_number", title: "row_number" },
                            { id: "city", title: "city" },
                            { id: "date", title: "date" },
                            { id: "reason", title: "reason" },
                            { id: "original_record", title: "original_record" }

                        ]

                    });

                    await rejectedWriter.writeRecords(rejectedRows);

                }

                /*
                ---------------------------------------------------------
                Cleaning Summary
                ---------------------------------------------------------
                */

                log("");
                log("==================================================");
                log("CLEANING SUMMARY");
                log("==================================================");

                log(`Rows Read                : ${statistics.rowsRead}`);
                log(`Valid Rows               : ${statistics.validRows}`);
                log(`Rejected Rows            : ${statistics.rejectedRows}`);
                log(`Duplicate Rows           : ${statistics.duplicateRows}`);

                /*
                ---------------------------------------------------------
                Missing Values
                ---------------------------------------------------------
                */

                log("");
                log("Missing Value Statistics");
                log("-------------------------------------------");

                Object.entries(statistics.missingValues)

                    .sort()

                    .forEach(([column,count])=>{

                        log(`${column.padEnd(20)} : ${count}`);

                    });

                /*
                ---------------------------------------------------------
                Invalid Numeric Columns
                ---------------------------------------------------------
                */

                log("");
                log("Invalid Numeric Values");
                log("-------------------------------------------");

                Object.entries(statistics.invalidNumericValues)

                    .sort()

                    .forEach(([column,count])=>{

                        log(`${column.padEnd(20)} : ${count}`);

                    });

                /*
                ---------------------------------------------------------
                Rejected Reason Summary
                ---------------------------------------------------------
                */

                log("");
                log("Rejected Reason Summary");
                log("-------------------------------------------");

                Object.entries(statistics.rejectedReasons)

                    .sort()

                    .forEach(([reason,count])=>{

                        log(`${reason.padEnd(35)} : ${count}`);

                    });

                /*
                ---------------------------------------------------------
                Duplicate Keys
                ---------------------------------------------------------
                */

                if(statistics.duplicateKeys.length>0){

                    log("");
                    log("Duplicate Records (First 20)");
                    log("-------------------------------------------");

                    statistics.duplicateKeys

                        .slice(0,20)

                        .forEach(key=>log(key));

                }

                /*
                ---------------------------------------------------------
                Database Mapping
                ---------------------------------------------------------
                */

                log("");
                log("CSV -> DATABASE COLUMN MAPPING");
                log("-------------------------------------------");

                log("City           -> city_id (resolved during transformation)");
                log("Date           -> observation_date");
                log("PM2.5          -> pm25");
                log("PM10           -> pm10");
                log("NO             -> no");
                log("NO2            -> no2");
                log("NOx            -> nox");
                log("NH3            -> nh3");
                log("CO             -> co");
                log("SO2            -> so2");
                log("O3             -> o3");
                log("Benzene        -> benzene");
                log("Toluene        -> toluene");
                log("Xylene         -> xylene");
                log("AQI            -> aqi");
                log("AQI_Bucket     -> aqi_bucket");

                /*
                ---------------------------------------------------------
                Columns Not Stored
                ---------------------------------------------------------
                */

                log("");
                log("COLUMNS NOT STORED");
                log("-------------------------------------------");

                DERIVED_COLUMNS.forEach(column=>{

                    log(`${column.column}`);

                    log(`Reason : ${column.reason}`);

                    log("");

                });

                /*
                ---------------------------------------------------------
                Execution Time
                ---------------------------------------------------------
                */

                const executionTime =

                    ((Date.now()-statistics.startTime)/1000)

                    .toFixed(2);

                log("");
                log("==================================================");
                log("PROCESS COMPLETED SUCCESSFULLY");
                log("==================================================");

                log(`Execution Time : ${executionTime} seconds`);
                log(`Clean File     : ${outputFile}`);

                if(rejectedRows.length>0){

                    log(`Rejected File  : ${rejectedFile}`);

                }

                /*
                ---------------------------------------------------------
                Save Log File
                ---------------------------------------------------------
                */

                saveLog(logFile);

                resolve({

                    cleanFile:outputFile,

                    rejectedFile:rejectedRows.length>0

                        ? rejectedFile

                        : null,

                    logFile,

                    statistics

                });

            }

            catch(error){

                reject(error);

            }

        })

        .on("error",(error)=>{

            reject(error);

        });

    });

}

module.exports = cleanSchemaA;