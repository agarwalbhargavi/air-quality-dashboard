const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { createObjectCsvWriter } = require("csv-writer");

const supabase = require("../config/supabaseClient");

/*
=========================================================
TRANSFORM SCHEMA B

Input
Cleaned Station Pollution CSV

Output
Database Ready CSV

Responsibilities

✓ Resolve state → state_id
✓ Resolve city → city_id
✓ Resolve station → station_id
✓ Create station if not present
✓ Produce transformed CSV
✓ Generate logs

=========================================================
*/

const OUTPUT_FOLDER="./transformed_data";
const REJECT_FOLDER="./rejected_data";
const LOG_FOLDER="./logs";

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

        transformedRows:0,

        rejectedRows:0,

        exactStateMatches:0,

        exactCityMatches:0,

        aliasMatches:0,

        existingStations:0,

        newStations:0,

        unknownStates:0,

        unknownCities:0,

        rejectedReasons:{},

        startTime:Date.now()

    };

}

function increment(object,key){

    object[key]=(object[key]||0)+1;

}

/*
=========================================================
NORMALIZE STRING
=========================================================
*/

function normalize(value){

    if(value===undefined || value===null){

        return "";

    }

    return String(value)

        .trim()

        .toLowerCase()

        .replace(/\s+/g," ");

}

/*
=========================================================
LOAD STATE MASTER

Map

"karnataka"

↓

{

state_id:3

}

=========================================================
*/

async function loadStateMaster(){

    const {data,error}=await supabase

        .from("state_master")

        .select("state_id,state_name");

    if(error){

        throw new Error(

            "Unable to load state_master : "

            +error.message

        );

    }

    const stateMap=new Map();

    data.forEach(state=>{

        stateMap.set(

            normalize(state.state_name),

            state.state_id

        );

    });

    return stateMap;

}

/*
=========================================================
LOAD CITY MASTER

Map

"karnataka|bengaluru"

↓

{

city_id

}

=========================================================
*/

async function loadCityMaster(){

    const {data,error}=await supabase

        .from("city_master")

        .select(`
            city_id,
            city_name,
            state_master(
                state_name
            )
        `);

    if(error){

        throw new Error(

            "Unable to load city_master : "

            +error.message

        );

    }

    const cityMap=new Map();

    data.forEach(city=>{

        const stateName=

            city.state_master?.state_name;

        const key=

            normalize(stateName)

            +"|"+

            normalize(city.city_name);

        cityMap.set(

            key,

            city.city_id

        );

    });

    return cityMap;

}

/*
=========================================================
LOAD STATION MASTER

Map

city_id|station

↓

station_id

=========================================================
*/

async function loadStationMaster(){

    const {data,error}=await supabase

        .from("station_master")

        .select(

            "station_id,station_name,city_id"

        );

    if(error){

        throw new Error(

            "Unable to load station_master : "

            +error.message

        );

    }

    const stationMap=new Map();

    data.forEach(station=>{

        const key=

            station.city_id

            +"|"+

            normalize(station.station_name);

        stationMap.set(

            key,

            station.station_id

        );

    });

    return stationMap;

}

/*
=========================================================
LOAD CITY ANOMALY

Example

Bombay

↓

Mumbai

=========================================================
*/

async function loadCityAnomaly(){

    const {data,error}=await supabase

        .from("city_anomaly")

        .select(

            "source_city_name,canonical_city_name"

        );

    if(error){

        throw new Error(

            "Unable to load city_anomaly : "

            +error.message

        );

    }

    const anomalyMap=new Map();

    data.forEach(record=>{

        anomalyMap.set(

            normalize(record.source_city_name),

            normalize(record.canonical_city_name)

        );

    });

    return anomalyMap;

}

/*
=========================================================
RESOLVE STATE
=========================================================
*/

function resolveState(

    state,

    stateMap,

    statistics

){

    const stateId=

        stateMap.get(

            normalize(state)

        );

    if(!stateId){

        statistics.unknownStates++;

        increment(

            statistics.rejectedReasons,

            "Unknown State"

        );

        return{

            success:false,

            reason:"Unknown State"

        };

    }

    statistics.exactStateMatches++;

    return{

        success:true,

        state_id:stateId

    };

}
/*
=========================================================
RESOLVE CITY
=========================================================
*/

function resolveCity(

    state,
    city,
    cityMap,
    anomalyMap,
    statistics

){

    let cityName = normalize(city);

    const alias = anomalyMap.get(cityName);

    if(alias){

        cityName = alias;

        statistics.aliasMatches++;

    }

    const key =

        normalize(state)

        +"|"+

        cityName;

    const cityId = cityMap.get(key);

    if(!cityId){

        statistics.unknownCities++;

        increment(

            statistics.rejectedReasons,

            "Unknown City"

        );

        return{

            success:false,

            reason:"Unknown City"

        };

    }

    statistics.exactCityMatches++;

    return{

        success:true,

        city_id:cityId

    };

}

/*
=========================================================
RESOLVE STATION
=========================================================
*/

function resolveStation(

    cityId,
    station,
    stationMap

){

    const key =

        cityId

        +"|"+

        normalize(station);

    const stationId=

        stationMap.get(key);

    if(!stationId){

        return{

            success:false

        };

    }

    return{

        success:true,

        station_id:stationId

    };

}

/*
=========================================================
CREATE NEW STATION
=========================================================
*/

async function createStationIfMissing(

    row,

    cityId,

    stationMap,

    statistics

){

    const {data,error}=await supabase

        .from("station_master")

        .insert({

            city_id:cityId,

            station_name:row.station,

            latitude:Number(row.latitude),

            longitude:Number(row.longitude)

        })

        .select("station_id")

        .single();

    if(error){

        increment(

            statistics.rejectedReasons,

            "Station Creation Failed"

        );

        return{

            success:false,

            reason:error.message

        };

    }

    const key=

        cityId

        +"|"+

        normalize(row.station);

    stationMap.set(

        key,

        data.station_id

    );

    statistics.newStations++;

    return{

        success:true,

        station_id:data.station_id

    };

}

/*
=========================================================
MAIN TRANSFORMATION
=========================================================
*/

async function transformSchemaB(inputFile){

    createFolders();

    logMessages=[];

    const statistics=

        initializeStatistics();

    const transformedRows=[];

    const rejectedRows=[];

    const agencyFolder=

        path.basename(

            path.dirname(inputFile)

        );

    const fileName=

        path.basename(

            inputFile,

            ".csv"

        );

    const outputFile=path.join(

        OUTPUT_FOLDER,

        `${agencyFolder}_${fileName}_transformed.csv`

    );

    const rejectedFile=path.join(

        REJECT_FOLDER,

        `${agencyFolder}_${fileName}_transform_rejected.csv`

    );

    const logFile=path.join(

        LOG_FOLDER,

        `${agencyFolder}_${fileName}_transform.log`

    );

    const stateMap=

        await loadStateMaster();

    const cityMap=

        await loadCityMaster();

    const stationMap=

        await loadStationMaster();

    const anomalyMap=

        await loadCityAnomaly();

    log("==================================================");
    log("TRANSFORM SCHEMA B");
    log("==================================================");
    log("");

    return new Promise((resolve,reject)=>{

        fs.createReadStream(inputFile)

        .pipe(csv())

        .on("data",async(row)=>{

            statistics.rowsRead++;

            /*
            -----------------------------------------
            Resolve State
            -----------------------------------------
            */

            const stateResult=

                resolveState(

                    row.state,

                    stateMap,

                    statistics

                );

            if(!stateResult.success){

                statistics.rejectedRows++;

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:stateResult.reason,

                    original_record:

                        JSON.stringify(row)

                });

                return;

            }

            /*
            -----------------------------------------
            Resolve City
            -----------------------------------------
            */

            const cityResult=

                resolveCity(

                    row.state,

                    row.city,

                    cityMap,

                    anomalyMap,

                    statistics

                );

            if(!cityResult.success){

                statistics.rejectedRows++;

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    reason:cityResult.reason,

                    original_record:

                        JSON.stringify(row)

                });

                return;

            }

            /*
            -----------------------------------------
            Resolve Station
            -----------------------------------------
            */

            let stationResult=

                resolveStation(

                    cityResult.city_id,

                    row.station,

                    stationMap

                );

            if(stationResult.success){

                statistics.existingStations++;

            }

            /*
            -----------------------------------------
            Create Station
            -----------------------------------------
            */

            if(!stationResult.success){

                stationResult=

                    await createStationIfMissing(

                        row,

                        cityResult.city_id,

                        stationMap,

                        statistics

                    );

                if(!stationResult.success){

                    statistics.rejectedRows++;

                    rejectedRows.push({

                        row_number:

                            statistics.rowsRead,

                        reason:

                            stationResult.reason,

                        original_record:

                            JSON.stringify(row)

                    });

                    return;

                }

            }

            /*
            -----------------------------------------
            Database Ready Row
            -----------------------------------------
            */

            transformedRows.push({

                station_id:

                    stationResult.station_id,

                reading_timestamp:

                    row.last_update,

                pollutant_id:

                    row.pollutant_id,

                pollutant_min:

                    row.pollutant_min,

                pollutant_avg:

                    row.pollutant_avg,

                pollutant_max:

                    row.pollutant_max

            });

            statistics.transformedRows++;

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
                WRITE TRANSFORMED CSV
                =========================================
                */

                const writer = createObjectCsvWriter({

                    path: outputFile,

                    header: [

                        {
                            id: "station_id",
                            title: "station_id"
                        },

                        {
                            id: "reading_timestamp",
                            title: "reading_timestamp"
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
                            id: "pollutant_avg",
                            title: "pollutant_avg"
                        },

                        {
                            id: "pollutant_max",
                            title: "pollutant_max"
                        }

                    ]

                });

                await writer.writeRecords(transformedRows);

                /*
                =========================================
                WRITE REJECTED CSV
                =========================================
                */

                if(rejectedRows.length>0){

                    const rejectedWriter=createObjectCsvWriter({

                        path:rejectedFile,

                        header:[

                            {
                                id:"row_number",
                                title:"row_number"
                            },

                            {
                                id:"reason",
                                title:"reason"
                            },

                            {
                                id:"original_record",
                                title:"original_record"
                            }

                        ]

                    });

                    await rejectedWriter.writeRecords(rejectedRows);

                }

                /*
                =========================================
                SUMMARY
                =========================================
                */

                log("");
                log("==================================================");
                log("TRANSFORMATION SUMMARY");
                log("==================================================");
                log("");

                log(`Rows Read              : ${statistics.rowsRead}`);
                log(`Rows Transformed       : ${statistics.transformedRows}`);
                log(`Rows Rejected          : ${statistics.rejectedRows}`);
                log("");

                log(`Exact State Matches    : ${statistics.exactStateMatches}`);
                log(`Exact City Matches     : ${statistics.exactCityMatches}`);
                log(`Alias Matches          : ${statistics.aliasMatches}`);
                log("");

                log(`Existing Stations      : ${statistics.existingStations}`);
                log(`New Stations Created   : ${statistics.newStations}`);
                log("");

                log(`Unknown States         : ${statistics.unknownStates}`);
                log(`Unknown Cities         : ${statistics.unknownCities}`);
                log("");

                /*
                =========================================
                REJECTION SUMMARY
                =========================================
                */

                log("Rejected Reasons");
                log("--------------------------------");

                if(
                    Object.keys(statistics.rejectedReasons).length===0
                ){

                    log("No rejected rows.");

                }

                else{

                    Object.entries(

                        statistics.rejectedReasons

                    )

                    .forEach(([reason,count])=>{

                        log(`${reason} : ${count}`);

                    });

                }

                log("");

                /*
                =========================================
                COLUMN MAPPING
                =========================================
                */

                log("Database Mapping");
                log("--------------------------------");

                log("station            -> station_id");
                log("last_update        -> reading_timestamp");
                log("pollutant_id       -> pollutant_id");
                log("pollutant_min      -> pollutant_min");
                log("pollutant_avg      -> pollutant_avg");
                log("pollutant_max      -> pollutant_max");

                log("");

                /*
                =========================================
                COLUMNS NOT STORED
                =========================================
                */

                log("Columns Not Stored");
                log("--------------------------------");

                log("country");
                log("Reason : Available through state hierarchy.");
                log("");

                log("state");
                log("Reason : Replaced by state_id via city_master.");
                log("");

                log("city");
                log("Reason : Replaced by city_id.");
                log("");

                log("station");
                log("Reason : Replaced by station_id.");
                log("");

                log("latitude");
                log("Reason : Stored in station_master.");
                log("");

                log("longitude");
                log("Reason : Stored in station_master.");
                log("");

                log("year");
                log("Reason : Derived from reading_timestamp.");
                log("");

                log("month");
                log("Reason : Derived from reading_timestamp.");
                log("");

                log("quarter");
                log("Reason : Derived from reading_timestamp.");
                log("");

                log("season");
                log("Reason : Derived using season_master.");
                log("");

                /*
                =========================================
                EXECUTION DETAILS
                =========================================
                */

                const executionTime=(

                    (Date.now()-statistics.startTime)/1000

                ).toFixed(2);

                log("==================================================");
                log("TRANSFORMATION COMPLETED");
                log("==================================================");
                log("");

                log(`Execution Time : ${executionTime} seconds`);
                log(`Output File    : ${outputFile}`);

                if(rejectedRows.length>0){

                    log(`Rejected File  : ${rejectedFile}`);

                }

                else{

                    log("Rejected File  : Not Created");

                }

                log(`Log File       : ${logFile}`);

                saveLog(logFile);

                resolve({

                    transformedFile:outputFile,

                    rejectedFile:

                        rejectedRows.length>0

                        ? rejectedFile

                        : null,

                    logFile,

                    statistics

                });

            }

            catch(error){

                log("");
                log("==================================================");
                log("TRANSFORMATION FAILED");
                log("==================================================");
                log(error.message);

                try{

                    saveLog(logFile);

                }

                catch(e){

                    console.error(e.message);

                }

                reject(error);

            }

        })

        .on("error",(error)=>{

            reject(error);

        });

    });

}

module.exports = transformSchemaB;