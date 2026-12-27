import "dotenv/config";
import express from "express";
import { errorHandler } from "./src/middleware/error-handler.js";
import { db } from "./db/config.js";
import cors from "cors";
import { authenticateUser } from "./src/middleware/authentication.js";
import { mainRouter } from "./src/api/routes.js";

const app = express();
const port = process.env.PORT || 3777;

if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
  console.warn(
    "Password-reset email is disabled until SMTP_USER and SMTP_PASS are configured in backend/.env.",
  );
}

const smtpHost = process.env.SMTP_HOST || "smtp.hostinger.com";
if (smtpHost.includes("@") || smtpHost.includes("://")) {
  console.warn(
    "SMTP_HOST is invalid. Set it to a mail server hostname such as smtp.hostinger.com.",
  );
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get("/health", authenticateUser, (req, res) => {
  res.json({ status: "ok", timestamp: new Date() });
});

// main router
// Adds /api prefix to every route inside mainRouter.
app.use("/api", mainRouter);

// Registers centralized error handling after the routes.
app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    const connection = await db.getConnection();

    console.log("Database connection established successfully.");
    connection.release();

    app.listen(port, (err) => {
      if (err) {
        console.error("Failed to start the server:", err.message);
        process.exit(1);
      }
      console.log(`Server running on port http://localhost:${port}`);
    });
  } catch (error) {
    console.error(
      "Failed to connect to the database. Server not started.",
      error.message,
    );
    process.exit(1);
  }
};

startServer();
