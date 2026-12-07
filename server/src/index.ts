import app from './app.js';
const port = Number(process.env.PORT) || 4870;
app.listen(port, () => console.log(`Noorly API on http://localhost:${port}`));
