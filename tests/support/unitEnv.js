// Модульным тестам база не нужна: достаточно формально заполненных переменных.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL ??= "postgresql://unit:unit@127.0.0.1:1/unit_test";
process.env.JWT_SECRET ??= "unit-test-secret-unit-test-secret-1234";
process.env.MAIL_TRANSPORT = "memory";
