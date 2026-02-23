const express = require("express");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const path = require("path");
dotenv.config();

require("./models/Role");
require("./models/Department");
require("./models/User");
try { require("./models"); } catch (e) { }

const app = express();

app.use(express.json());

// EMERGENCY TEST ROUTES - No auth, no database
app.get('/api/ping', (req, res) => {
  res.json({ success: true, message: 'Server is alive', timestamp: Date.now() });
});

app.get('/api/test-db', async (req, res) => {
  try {
    const state = mongoose.connection.readyState;
    const stateMap = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

    if (state === 1) {
      const start = Date.now();
      await mongoose.connection.db.admin().ping();
      const duration = Date.now() - start;

      res.json({
        success: true,
        dbState: stateMap[state],
        pingMs: duration
      });
    } else {
      res.status(500).json({
        success: false,
        dbState: stateMap[state]
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

app.get('/api/test-dept-raw', async (req, res) => {
  try {
    const Department = require('./models/Department');
    const count = await Department.countDocuments();
    res.json({ success: true, departmentCount: count });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Continue with your CORS and other middleware...


const allowedOrigins = [
  "http://localhost:3000",
  "https://pms.kanan.co",
  "http://pms.kanan.co"
];

// CORS - simplified
app.use((req, res, next) => {
  const origin = req.headers.origin;

  if (origin) {
    res.header("Access-Control-Allow-Origin", origin);
  } else {
    res.header("Access-Control-Allow-Origin", "*");
  }

  res.header("Access-Control-Allow-Credentials", "true");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, PATCH, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  next();
});

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const departmentRoutes = require("./routes/departmentRoutes");
const roleRoutes = require("./routes/roleRoutes");
const kraRoutes = require("./routes/kraRoutes");
const kpiRoutes = require("./routes/kpiRoutes");
const taskRoutes = require('./routes/taskRoutes');
const taskDueDateHistoryRoutes = require('./routes/taskDueDateHistoryRoutes');
const assignmentRoutes = require("./routes/assignmentRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const reviewWorkflowRoutes = require('./routes/reviewWorkflowRoutes');
const settingsRoutes = require("./routes/settingsRoutes");
const profileRoutes = require("./routes/profileRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/kra", kraRoutes);
app.use("/api/kpi", kpiRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/task-due-history', taskDueDateHistoryRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/reviews", reviewWorkflowRoutes);
app.use("/api", profileRoutes);

app.get("/", (req, res) => res.send("PMS Backend API running 🚀"));

app.use((err, req, res, next) => {
  res.status(500).json({ message: "Internal server error", error: err.message });
});

mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 30000,
})
  .then(async () => {
    const ensureDefaultRoles = require('./utils/ensureDefaultRoles');
    try {
      await ensureDefaultRoles();
    } catch (e) { }
  })
  .catch((err) => { });

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => { });
