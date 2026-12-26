const { createApp } = require("./app");
const { PORT } = require("./config");
const logger = require("./logger");
const { seedDemo } = require("./seed");

createApp().listen(PORT, () => {
  logger.info("server started", { port: PORT });
  seedDemo().catch((err) => logger.error("demo seed failed", { error: err.message }));
});
