// Два набора тестов: unit не обращается к базе, integration работает с настоящей PostgreSQL.
const common = {
  testEnvironment: "node",
  transform: {},
  clearMocks: true,
  restoreMocks: true
};

export default {
  // Интеграционные тесты делят одну базу, поэтому файлы выполняются по очереди.
  maxWorkers: 1,
  collectCoverageFrom: [
    "app.js",
    "{config,controllers,errors,middleware,routes,services,utils,validators}/**/*.js"
  ],
  projects: [
    {
      ...common,
      displayName: "unit",
      testMatch: ["<rootDir>/tests/unit/**/*.test.js"],
      setupFiles: ["<rootDir>/tests/support/unitEnv.js"]
    },
    {
      ...common,
      displayName: "integration",
      testMatch: ["<rootDir>/tests/integration/**/*.test.js"],
      globalSetup: "<rootDir>/tests/support/prepareTestDatabase.js",
      setupFiles: ["<rootDir>/tests/support/integrationEnv.js"]
    }
  ]
};
