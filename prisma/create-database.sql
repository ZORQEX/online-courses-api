-- Выполните от имени суперпользователя PostgreSQL, заменив пароль:
--   psql -U postgres -h localhost -f prisma/create-database.sql
CREATE ROLE courses LOGIN PASSWORD 'CHANGE_ME' CREATEDB;
CREATE DATABASE online_courses OWNER courses;
CREATE DATABASE online_courses_test OWNER courses;
