const os = require('node:os');
const express = require('express');
const { createApp } = require('./src/app');

const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';

let appPromise = null;

function getReadyApp() {
  if (!appPromise) {
    appPromise = createApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

// Synchronous Express wrapper exported for Vercel serverless / Express runtime
const vercelApp = express();
vercelApp.use(async (req, res, next) => {
  try {
    const { app } = await getReadyApp();
    return app(req, res, next);
  } catch (err) {
    return next(err);
  }
});

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

async function startLocalServer() {
  const { app, db } = await getReadyApp();

  const server = app.listen(PORT, HOST, () => {
    console.log('');
    console.log('  ====================================================');
    console.log('   Rabbit - Reading Habit Activity');
    console.log('   Labschool Cibubur | Friday Book Club');
    console.log(`   Database: ${db.dialect === 'postgres' ? 'PostgreSQL (Supabase)' : 'Local SQLite'}`);
    console.log('  ====================================================');
    console.log(`   Local URL:   http://localhost:${PORT}`);
    for (const ip of getLanAddresses()) {
      console.log(`   School WiFi: http://${ip}:${PORT}`);
    }
    console.log('  ====================================================');
    console.log('');
  });

  function shutdown() {
    server.close(async () => {
      try {
        await db.close();
      } catch {
        // ignore
      }
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module && process.env.VERCEL !== '1') {
  startLocalServer().catch((err) => {
    console.error('Failed to start Rabbit server:', err);
    process.exit(1);
  });
}

module.exports = vercelApp;
