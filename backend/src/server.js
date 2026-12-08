require('dotenv').config();
const app = require('./app');
const connectDatabase = require('./config/db');

const port = Number(process.env.PORT) || 5000;

connectDatabase()
  .then(() => app.listen(port, () => console.log(`Helpora API listening on http://localhost:${port}`)))
  .catch((error) => {
    console.error(`Helpora API could not connect to MongoDB: ${error.message}`);
    process.exitCode = 1;
  });
