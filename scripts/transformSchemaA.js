const fs = require("fs");
const path = require("path");
const csv = require("csv-parser");
const { createObjectCsvWriter } = require("csv-writer");
const supabase = require("../config/supabaseClient");

/*
=========================================================
TRANSFORM SCHEMA A

Input :
Cleaned Pollution CSV

Output :
Database Ready Pollution CSV

Responsibilities

✓ Resolve City → city_id
✓ Handle city aliases
✓ Detect ambiguous cities
✓ Reject unknown cities
✓ Produce transformed CSV

=========================================================
*/

const OUTPUT_FOLDER = "./transformed_data";
const REJECT_FOLDER = "./rejected_data";
const LOG_FOLDER = "./logs";

/*
=========================================================
CREATE REQUIRED FOLDERS
=========================================================
*/

function createFolders(){

    [OUTPUT_FOLDER,REJECT_FOLDER,LOG_FOLDER].forEach(folder=>{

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

        exactMatches:0,

        aliasMatches:0,

        ambiguousCities:0,

        unknownCities:0,

        rejectedReasons:{},

        startTime:Date.now()

    };

}

function increment(obj,key){

    obj[key]=(obj[key]||0)+1;

}

/*
=========================================================
NORMALIZE STRING

Example

"  New   Delhi "

↓

"new delhi"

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
LOAD CITY MASTER

Creates

Map

Key

"mumbai"

↓

[
   {
      city_id:5,
      city_name:"Mumbai"
   }
]

If duplicate city names exist

Rampur

↓

[
   {...UP...},
   {...Himachal...}
]

=========================================================
*/

async function loadCityMaster() {
    const { data, error } = await supabase
        .from("city_master")
        .select("city_id, city_name, state_id");

    if (error) {
        console.error("Full city_master error:", {
            message: error.message,
            code: error.code,
            details: error.details,
            hint: error.hint
        });

        throw new Error(
            "Unable to load city_master: " + error.message
        );
    }

    const cityMap = new Map();

    (data || []).forEach(city => {
        const key = normalize(city.city_name);

        if (!cityMap.has(key)) {
            cityMap.set(key, []);
        }

        cityMap.get(key).push({
            city_id: city.city_id,
            city_name: city.city_name,
            state_id: city.state_id
        });
    });

    console.log(
        `city_master loaded successfully: ${data?.length || 0} rows`
    );

    return cityMap;
}

/*
=========================================================
LOAD CITY ANOMALY

Example

Bangalore

↓

Bengaluru

=========================================================
*/

async function loadCityAnomaly(){

    const {data,error}=await supabase

        .from("city_anomaly")

        .select("source_city_name,canonical_city_name");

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
RESOLVE CITY

Priority

1 Exact Match

2 Alias Match

3 Ambiguous

4 Unknown

=========================================================
*/

function resolveCity(

    city,

    cityMap,

    anomalyMap,

    statistics

){

    city=normalize(city);

    /*
    -------------------------------------
    Try Exact Match
    -------------------------------------
    */

    let matches=cityMap.get(city);

    /*
    -------------------------------------
    Try Alias
    -------------------------------------
    */

    if(!matches){

        const canonicalCity=

            anomalyMap.get(city);

        if(canonicalCity){

            matches=

                cityMap.get(canonicalCity);

            if(matches){

                statistics.aliasMatches++;

            }

        }

    }

    else{

        statistics.exactMatches++;

    }

    /*
    -------------------------------------
    Unknown City
    -------------------------------------
    */

    if(!matches){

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

    /*
    -------------------------------------
    Ambiguous City

    Example

    Rampur

    UP

    Rampur

    Himachal

    Since dataset has no State,
    reject the row.
    -------------------------------------
    */

    if(matches.length>1){

        statistics.ambiguousCities++;

        increment(

            statistics.rejectedReasons,

            "Ambiguous City"

        );

        return{

            success:false,

            reason:"Ambiguous City"

        };

    }

    /*
    -------------------------------------
    Success
    -------------------------------------
    */

    return{

        success:true,

        city_id:matches[0].city_id,

        city_name:matches[0].city_name

    };

}
/*
=========================================================
MAIN TRANSFORMATION
=========================================================
*/

async function transformSchemaA(inputFile){

    createFolders();

    logs=[];

    const statistics=initializeStatistics();

    const cityMap=await loadCityMaster();

    const anomalyMap=await loadCityAnomaly();

    const transformedRows=[];

    const rejectedRows=[];

    const duplicateChecker=new Set();

    const agencyFolder=path.basename(path.dirname(inputFile));

    const fileName=path.basename(inputFile,".csv");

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

    log("==================================================");
    log("TRANSFORMATION STARTED");
    log("==================================================");
    log("");
    log(`Input File      : ${inputFile}`);
    log(`Output File     : ${outputFile}`);
    log(`Rejected File   : ${rejectedFile}`);
    log("");

    return new Promise((resolve,reject)=>{

        fs.createReadStream(inputFile)

        .pipe(csv())

        .on("headers",(headers)=>{

            log("Detected Columns");
            log("--------------------------------");

            headers.forEach(col=>log(col));

            log("");

        })

        .on("data",(row)=>{

            statistics.rowsRead++;

            /*
            -----------------------------------
            Resolve City
            -----------------------------------
            */

            const cityResult=resolveCity(

                row.city,

                cityMap,

                anomalyMap,

                statistics

            );

            if(!cityResult.success){

                statistics.rejectedRows++;

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    city:row.city,

                    observation_date:row.observation_date,

                    reason:cityResult.reason,

                    original_record:JSON.stringify(row)

                });

                return;

            }

            /*
            -----------------------------------
            Duplicate Check

            city_id + observation_date

            Database unique key
            -----------------------------------
            */

            const duplicateKey=

                cityResult.city_id

                +"|"+

                row.observation_date;

            if(duplicateChecker.has(duplicateKey)){

                statistics.rejectedRows++;

                increment(

                    statistics.rejectedReasons,

                    "Duplicate Record"

                );

                rejectedRows.push({

                    row_number:statistics.rowsRead,

                    city:row.city,

                    observation_date:row.observation_date,

                    reason:"Duplicate Record",

                    original_record:JSON.stringify(row)

                });

                return;

            }

            duplicateChecker.add(duplicateKey);

            /*
            -----------------------------------
            Database Ready Row
            -----------------------------------
            */

            transformedRows.push({

                city_id:cityResult.city_id,

                observation_date:row.observation_date,

                pm25:row.pm25,

                pm10:row.pm10,

                no:row.no,

                no2:row.no2,

                nox:row.nox,

                nh3:row.nh3,

                co:row.co,

                so2:row.so2,

                o3:row.o3,

                benzene:row.benzene,

                toluene:row.toluene,

                xylene:row.xylene,

                aqi:row.aqi,

                aqi_bucket:row.aqi_bucket

            });

            statistics.transformedRows++;

        })

        .on("end",async()=>{

            try{

                /*
                -----------------------------------
                Write Transformed CSV
                -----------------------------------
                */

                const writer=createObjectCsvWriter({

                    path:outputFile,

                    header:[

                        {id:"city_id",title:"city_id"},
                        {id:"observation_date",title:"observation_date"},
                        {id:"pm25",title:"pm25"},
                        {id:"pm10",title:"pm10"},
                        {id:"no",title:"no"},
                        {id:"no2",title:"no2"},
                        {id:"nox",title:"nox"},
                        {id:"nh3",title:"nh3"},
                        {id:"co",title:"co"},
                        {id:"so2",title:"so2"},
                        {id:"o3",title:"o3"},
                        {id:"benzene",title:"benzene"},
                        {id:"toluene",title:"toluene"},
                        {id:"xylene",title:"xylene"},
                        {id:"aqi",title:"aqi"},
                        {id:"aqi_bucket",title:"aqi_bucket"}

                    ]

                });

                await writer.writeRecords(transformedRows);

                /*
                -----------------------------------
                Write Rejected CSV
                -----------------------------------
                */

                if(rejectedRows.length>0){

                    const rejectedWriter=createObjectCsvWriter({

                        path:rejectedFile,

                        header:[

                            {id:"row_number",title:"row_number"},
                            {id:"city",title:"city"},
                            {id:"observation_date",title:"observation_date"},
                            {id:"reason",title:"reason"},
                            {id:"original_record",title:"original_record"}

                        ]

                    });

                    await rejectedWriter.writeRecords(rejectedRows);

                }

                /*
                -----------------------------------
                Summary
                -----------------------------------
                */

                log("");
                log("==================================================");
                log("TRANSFORMATION SUMMARY");
                log("==================================================");

                log(`Rows Read           : ${statistics.rowsRead}`);
                log(`Rows Transformed    : ${statistics.transformedRows}`);
                log(`Rows Rejected       : ${statistics.rejectedRows}`);
                log(`Exact Matches       : ${statistics.exactMatches}`);
                log(`Alias Matches       : ${statistics.aliasMatches}`);
                log(`Unknown Cities      : ${statistics.unknownCities}`);
                log(`Ambiguous Cities    : ${statistics.ambiguousCities}`);

                log("");
                log("Rejected Reasons");
                log("--------------------------------");

                Object.entries(statistics.rejectedReasons)

                .forEach(([reason,count])=>{

                    log(`${reason} : ${count}`);

                });

                log("");
                log("Database Mapping");
                log("--------------------------------");

                log("city              -> city_id");
                log("observation_date  -> observation_date");
                log("All pollutant columns retained");
                log("City removed after mapping");

                log("");
                log("Columns Not Stored");
                log("--------------------------------");

                log("city");
                log("Reason : Replaced with city_id");
                log("");

                const executionTime=((Date.now()-statistics.startTime)/1000).toFixed(2);

                log("");
                log("Execution Time : "+executionTime+" seconds");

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

                reject(error);

            }

        })

        .on("error",(error)=>{

            reject(error);

        });

    });

}

module.exports=transformSchemaA;