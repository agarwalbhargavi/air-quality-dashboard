-- =========================================================
-- 1. STATE MASTER
-- =========================================================

CREATE TABLE state_master (
    state_id SERIAL PRIMARY KEY,
    state_name VARCHAR(100) NOT NULL UNIQUE,

    CONSTRAINT chk_state_name_not_blank
        CHECK (BTRIM(state_name) <> '')
);


-- =========================================================
-- 2. CITY MASTER
-- A city name can exist in more than one state.
-- Therefore uniqueness is city_name + state_id.
-- =========================================================

CREATE TABLE city_master (
    city_id SERIAL PRIMARY KEY,
    city_name VARCHAR(150) NOT NULL,
    state_id INT NOT NULL,

    CONSTRAINT fk_city_state
        FOREIGN KEY (state_id)
        REFERENCES state_master(state_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT uq_city_state
        UNIQUE (city_name, state_id),

    CONSTRAINT chk_city_name_not_blank
        CHECK (BTRIM(city_name) <> '')
);


-- =========================================================
-- 3. STATION MASTER
-- Latitude and longitude belong to the station.
-- =========================================================

CREATE TABLE station_master (
    station_id SERIAL PRIMARY KEY,
    station_name VARCHAR(250) NOT NULL,
    city_id INT NOT NULL,
    latitude DECIMAL(10,7),
    longitude DECIMAL(10,7),

    CONSTRAINT fk_station_city
        FOREIGN KEY (city_id)
        REFERENCES city_master(city_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT uq_station_city
        UNIQUE (station_name, city_id),

    CONSTRAINT chk_station_name_not_blank
        CHECK (BTRIM(station_name) <> ''),

    CONSTRAINT chk_latitude
        CHECK (
            latitude IS NULL
            OR latitude BETWEEN -90 AND 90
        ),

    CONSTRAINT chk_longitude
        CHECK (
            longitude IS NULL
            OR longitude BETWEEN -180 AND 180
        )
);


-- =========================================================
-- 4. POPULATION
-- Density and population category are not stored.
-- Density will be calculated as population / area_sq_km.
-- =========================================================

CREATE TABLE population (
    population_id SERIAL PRIMARY KEY,
    city_id INT NOT NULL,
    population_year INT NOT NULL,
    population_count BIGINT NOT NULL,
    area_sq_km DECIMAL(12,2),

    CONSTRAINT fk_population_city
        FOREIGN KEY (city_id)
        REFERENCES city_master(city_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT uq_population_city_year
        UNIQUE (city_id, population_year),

    CONSTRAINT chk_population_year
        CHECK (population_year BETWEEN 1800 AND 2200),

    CONSTRAINT chk_population_count
        CHECK (population_count >= 0),

    CONSTRAINT chk_area_sq_km
        CHECK (
            area_sq_km IS NULL
            OR area_sq_km > 0
        )
);


-- =========================================================
-- 5. CITY-DAY POLLUTION
-- For historical CSV:
-- City, Date, PM2.5, PM10, NO, NO2, NOx, NH3, CO,
-- SO2, O3, Benzene, Toluene, Xylene, AQI, AQI_Bucket
--
-- Year, month, quarter and season are not stored.
-- =========================================================

CREATE TABLE pollution_city_day (
    city_pollution_id SERIAL PRIMARY KEY,
    city_id INT NOT NULL,
    observation_date DATE NOT NULL,

    pm25 DECIMAL(12,4),
    pm10 DECIMAL(12,4),
    no_value DECIMAL(12,4),
    no2 DECIMAL(12,4),
    nox DECIMAL(12,4),
    nh3 DECIMAL(12,4),
    co DECIMAL(12,4),
    so2 DECIMAL(12,4),
    o3 DECIMAL(12,4),
    benzene DECIMAL(12,4),
    toluene DECIMAL(12,4),
    xylene DECIMAL(12,4),

    aqi INT,
    aqi_bucket VARCHAR(50),

    CONSTRAINT fk_city_pollution_city
        FOREIGN KEY (city_id)
        REFERENCES city_master(city_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT uq_city_pollution_date
        UNIQUE (city_id, observation_date),

    CONSTRAINT chk_city_pollution_values
        CHECK (
            pm25 IS NULL OR pm25 >= 0
        ),

    CONSTRAINT chk_city_pm10
        CHECK (
            pm10 IS NULL OR pm10 >= 0
        ),

    CONSTRAINT chk_city_no
        CHECK (
            no_value IS NULL OR no_value >= 0
        ),

    CONSTRAINT chk_city_no2
        CHECK (
            no2 IS NULL OR no2 >= 0
        ),

    CONSTRAINT chk_city_nox
        CHECK (
            nox IS NULL OR nox >= 0
        ),

    CONSTRAINT chk_city_nh3
        CHECK (
            nh3 IS NULL OR nh3 >= 0
        ),

    CONSTRAINT chk_city_co
        CHECK (
            co IS NULL OR co >= 0
        ),

    CONSTRAINT chk_city_so2
        CHECK (
            so2 IS NULL OR so2 >= 0
        ),

    CONSTRAINT chk_city_o3
        CHECK (
            o3 IS NULL OR o3 >= 0
        ),

    CONSTRAINT chk_city_benzene
        CHECK (
            benzene IS NULL OR benzene >= 0
        ),

    CONSTRAINT chk_city_toluene
        CHECK (
            toluene IS NULL OR toluene >= 0
        ),

    CONSTRAINT chk_city_xylene
        CHECK (
            xylene IS NULL OR xylene >= 0
        ),

    CONSTRAINT chk_city_aqi
        CHECK (
            aqi IS NULL OR aqi >= 0
        )
);


-- =========================================================
-- 6. STATION POLLUTION READING
-- For station-level CSV:
-- station, last_update, pollutant_id,
-- pollutant_min, pollutant_max, pollutant_avg
-- =========================================================

CREATE TABLE pollution_station_reading (
    station_reading_id SERIAL PRIMARY KEY,
    station_id INT NOT NULL,
    observation_time TIMESTAMPTZ NOT NULL,
    pollutant_code VARCHAR(30) NOT NULL,
    pollutant_min DECIMAL(12,4),
    pollutant_max DECIMAL(12,4),
    pollutant_avg DECIMAL(12,4),

    CONSTRAINT fk_station_reading_station
        FOREIGN KEY (station_id)
        REFERENCES station_master(station_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT uq_station_pollutant_time
        UNIQUE (
            station_id,
            observation_time,
            pollutant_code
        ),

    CONSTRAINT chk_pollutant_code_not_blank
        CHECK (BTRIM(pollutant_code) <> ''),

    CONSTRAINT chk_station_pollutant_min
        CHECK (
            pollutant_min IS NULL
            OR pollutant_min >= 0
        ),

    CONSTRAINT chk_station_pollutant_max
        CHECK (
            pollutant_max IS NULL
            OR pollutant_max >= 0
        ),

    CONSTRAINT chk_station_pollutant_avg
        CHECK (
            pollutant_avg IS NULL
            OR pollutant_avg >= 0
        ),

    CONSTRAINT chk_station_min_max
        CHECK (
            pollutant_min IS NULL
            OR pollutant_max IS NULL
            OR pollutant_max >= pollutant_min
        )
);


-- =========================================================
-- 7. SEASON MASTER
-- Season is derived from the observation month.
-- =========================================================

CREATE TABLE season_master (
    month_number INT PRIMARY KEY,
    season_name VARCHAR(50) NOT NULL,

    CONSTRAINT chk_month_number
        CHECK (month_number BETWEEN 1 AND 12),

    CONSTRAINT chk_season_name_not_blank
        CHECK (BTRIM(season_name) <> '')
);


-- =========================================================
-- 8. INDEXES FOR FASTER JOINS AND DASHBOARD QUERIES
-- =========================================================

CREATE INDEX idx_city_master_state
ON city_master(state_id);

CREATE INDEX idx_station_master_city
ON station_master(city_id);

CREATE INDEX idx_population_city_year
ON population(city_id, population_year);

CREATE INDEX idx_city_pollution_city_date
ON pollution_city_day(city_id, observation_date);

CREATE INDEX idx_station_pollution_station_time
ON pollution_station_reading(station_id, observation_time);

CREATE INDEX idx_station_pollution_code
ON pollution_station_reading(pollutant_code);


-- =========================================================
-- 9. INSERT SEASON MAPPING
-- =========================================================

INSERT INTO season_master (
    month_number,
    season_name
)
VALUES
    (1, 'Winter'),
    (2, 'Winter'),
    (3, 'Summer'),
    (4, 'Summer'),
    (5, 'Summer'),
    (6, 'Monsoon'),
    (7, 'Monsoon'),
    (8, 'Monsoon'),
    (9, 'Monsoon'),
    (10, 'Post-Monsoon'),
    (11, 'Post-Monsoon'),
    (12, 'Winter');
