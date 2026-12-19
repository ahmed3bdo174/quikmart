// PM2 ecosystem configuration for QuikMart backend
// Run with: pm2 start ecosystem.config.js
// For local development, uses NODE_ENV=development (no HTTPS required)
// For production, set NODE_ENV=production and provide HTTPS certs
module.exports = {
  apps: [
    {
      name: "quikmart-backend",
      script: "src/server.js",
      instances: "max", // Use all available CPU cores
      exec_mode: "cluster", // Cluster mode for load balancing
      watch: false, // Disable in production
      max_memory_restart: "1G", // Restart if memory exceeds 1GB
      env: {
        NODE_ENV: "development",
        PORT: 5000,
      },
      env_production: {
        NODE_ENV: "production",
        PORT: 5000,
      },
      // Logging
      log_date_format: "YYYY-MM-DD HH:mm:ss Z",
      error_file: "logs/err.log",
      out_file: "logs/out.log",
      log_file: "logs/combined.log",
      merge_logs: true,
      // Restart policy
      autorestart: true,
      max_restarts: 10,
      min_uptime: "10s",
      restart_delay: 4000,
    },
  ],
};
