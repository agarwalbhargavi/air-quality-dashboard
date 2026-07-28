require("dotenv").config();

const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseSecretKey =
    process.env.SUPABASE_SECRET_KEY?.trim();

if (!supabaseUrl) {
    throw new Error("SUPABASE_URL is missing from .env");
}

if (!supabaseSecretKey) {
    throw new Error(
        "SUPABASE_SECRET_KEY is missing from .env"
    );
}

const supabase = createClient(
    supabaseUrl,
    supabaseSecretKey,
    {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    }
);

module.exports = supabase;