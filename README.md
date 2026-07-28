# 🌍 Air Quality Monitoring Dashboard

A full-stack Air Quality Monitoring Dashboard built using the MERN ecosystem (React + Node.js + PostgreSQL). The application performs ETL (Extract, Transform, Load) on pollution and population datasets, stores them in a normalized PostgreSQL database, exposes REST APIs, and visualizes air quality insights through interactive charts.

---

# 📌 Features

- ETL pipeline for pollution and population datasets
- Data cleaning and transformation
- PostgreSQL normalized database
- REST APIs using Express.js
- Interactive React dashboard
- Seasonal AQI analysis
- Population-weighted AQI analysis
- City and State master tables
- Modular backend architecture

---

# 🛠 Tech Stack

## Frontend

- React
- Vite
- Axios
- Recharts

## Backend

- Node.js
- Express.js
- PostgreSQL
- pg
- dotenv

## Database

- PostgreSQL (Supabase)

---

# 📂 Project Structure

```
air-quality-monitoring-dashboard/
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── routes/
│   ├── services/
│   ├── scripts/
│   ├── generated/
│   ├── cleaned_data/
│   ├── transformed_data/
│   └── server.js
│
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── charts/
│   │   ├── assets/
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
│
└── README.md
```

---

# 📊 Database Schema

The database is normalized into four major tables.

## State Master

Stores all Indian states.

## City Master

Stores all cities along with their respective state.

## Pollution City Day

Stores daily AQI and pollutant readings.

Fields include:

- AQI
- PM2.5
- PM10
- NO
- NO₂
- NH₃
- SO₂
- CO
- O₃
- Benzene
- Toluene
- Xylene

## Population

Stores

- Population
- Area
- Population Year

Each city references the City Master table using foreign keys.

---

# ⚙️ ETL Pipeline

The backend contains automated ETL scripts.

## Step 1

Profile raw datasets

```
profilePopulation.js
profilePollution1.js
profilePollution2.js
```

## Step 2

Clean datasets

```
cleanPopulation.js
cleanPollution1.js
cleanPollution2.js
```

## Step 3

Transform datasets

```
transformPopulation.js
transformPollution1.js
transformPollution2.js
```

## Step 4

Import into PostgreSQL

```
importPopulation.js
importPollution.js
```



# 📉 Dashboard Visualizations

## Seasonal Swings

Displays the worst AQI cities for:

- Winter
- Summer
- Monsoon
- Post-Monsoon

Users can change the season using a dropdown.

---

## Population Weighted AQI

Ranks cities using a weighted AQI score considering both

- Population
- Average AQI

---

# 🚀 Installation

## Clone Repository

```bash
git clone https://github.com/your-username/air-quality-monitoring-dashboard.git
```

---

## Backend

Navigate to backend

```bash
cd backend
```

Install packages

```bash
npm install
```

Create a `.env`

```
DATABASE_URL=your_database_url
PORT=3000
```

Run server

```bash
npm run dev
```

---

## Frontend

Navigate to frontend

```bash
cd frontend
```

Install dependencies

```bash
npm install
```

Run Vite

```bash
npm run dev
```



# 👩‍💻 Author

**Bhargavi Agrawal**

Built as a full-stack data engineering and visualization project demonstrating:

- ETL Pipeline Development
- PostgreSQL Database Design
- Backend API Development
- React Dashboard Development
- Data Visualization
- Full-Stack Web Development

