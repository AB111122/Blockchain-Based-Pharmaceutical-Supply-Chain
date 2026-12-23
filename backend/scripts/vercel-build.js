const { execSync } = require("child_process");

function run(cmd) {
  execSync(cmd, { stdio: "inherit" });
}

run("npx prisma generate");

// Automatically sync Prisma schema on Vercel builds once a hosted Postgres DB is attached
if (process.env.VERCEL && (process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING)) {
  try {
    console.log("Applying Prisma schema to hosted PostgreSQL...");
    run("npx prisma db push --skip-generate --accept-data-loss");
  } catch (err) {
    console.warn("Warning: prisma db push failed during build:", err.message);
  }
}

run("npx tsc");
