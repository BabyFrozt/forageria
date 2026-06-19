// Storage facade — MongoDB when MONGODB_URI is set, else the file/memory backend.
// All methods are async.
module.exports = process.env.MONGODB_URI
  ? require('./store-mongo')
  : require('./store-file');
