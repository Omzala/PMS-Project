// backend/models/index.js
// Registers all Mongoose models before they're used anywhere else
require("./Department");
require("./Role");
require("./KRA");
require("./KPI");
require("./KRAssignment");
require("./Task");
require('./TaskDueDateHistory');
require("./User");
require("./Counter");
require("./ProfileUpdateLog");
require("./SystemSettings");
require("./ReviewWorkflow");

console.log("All Mongoose models registered successfully");
