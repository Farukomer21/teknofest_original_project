const { randomUUID } = require("crypto");

module.exports = function correlator(req, res, next) {
  req.correlationId = req.headers["x-correlator"] || randomUUID();
  res.setHeader("x-correlator", req.correlationId);
  next();
};
