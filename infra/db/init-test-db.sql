-- Runs only on the first start of the dev database volume.
-- Separate database for e2e tests so they never touch development data.
CREATE DATABASE sst_hesego_test;
