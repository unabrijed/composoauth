const names = ["OPENAI_API_KEY", "DATABASE_URL", "RATE_LIMIT_SALT"];
for (const name of names) console.log(`${name}: ${process.env[name] ? "configured" : "missing"}`);
console.log(`Model: ${process.env.OPENAI_MODEL || "gpt-5.4-mini"}`);
console.log(`Generation: ${process.env.GENERATION_ENABLED === "false" ? "paused" : "enabled when credentials are configured"}`);
process.exitCode = names.every((name) => process.env[name]) ? 0 : 1;
