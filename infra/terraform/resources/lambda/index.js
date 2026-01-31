const fallback = (event) => ({
  statusCode: 501,
  headers: {
    "content-type": "application/json",
  },
  body: JSON.stringify({
    message: "CloudCanvas API not implemented yet",
    path: event.rawPath || event.path,
  }),
});

let handler = null;

try {
  handler = require("./dist/index.js").handler;
} catch (error) {
  handler = null;
}

exports.handler = async (event, context) => {
  if (handler) {
    return handler(event, context);
  }

  return fallback(event);
};
