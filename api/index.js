const express = require('express');
const { createApp } = require('../src/app');

let appPromise = null;

function getApp() {
  if (!appPromise) {
    appPromise = createApp().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

const handler = express();
handler.use(async (req, res, next) => {
  try {
    const { app } = await getApp();
    return app(req, res, next);
  } catch (err) {
    return next(err);
  }
});

module.exports = handler;
