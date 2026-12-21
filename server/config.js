const REQUIRED_ENV = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];

export function validateConfig(env = process.env) {
  const missing = REQUIRED_ENV.filter((key) => !Object.prototype.hasOwnProperty.call(env, key)
    || (key !== 'DB_PASSWORD' && !String(env[key] || '').trim()));

  if (missing.length) {
    throw new Error(`Missing required environment value(s): ${missing.join(', ')}. Add them to the project .env file.`);
  }

  const port = Number(env.DB_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Invalid DB_PORT: expected an integer between 1 and 65535.');
  }
  const appPort = Number(env.PORT || 3000);
  if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) {
    throw new Error('Invalid PORT: expected an integer between 1 and 65535.');
  }
  if (String(env.JWT_SECRET).trim().length < 32) {
    throw new Error('Invalid JWT_SECRET: set a private random secret of at least 32 characters in .env.');
  }

  return {
    port: appPort,
    database: {
      host: String(env.DB_HOST).trim(),
      port,
      user: String(env.DB_USER).trim(),
      password: String(env.DB_PASSWORD),
      database: String(env.DB_NAME).trim(),
    },
  };
}
