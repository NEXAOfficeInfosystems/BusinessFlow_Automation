import path from 'node:path';
import winston from 'winston';
import { maskSensitive } from './masker';

const { combine, timestamp, errors, printf, colorize, json } = winston.format;
const LOG_DIR = path.resolve(__dirname, '..', 'logs');

/** Masks every field of the log record except the level, so secrets never reach any transport. */
const maskFormat = winston.format((info) => {
  for (const key of Object.keys(info)) {
    if (key === 'level') continue;
    info[key] = maskSensitive(info[key], key === 'message' ? undefined : key);
  }
  return info;
});

const consoleFormat = combine(
  errors({ stack: true }),
  maskFormat(),
  timestamp({ format: 'HH:mm:ss.SSS' }),
  colorize(),
  printf(({ level, message, timestamp: ts, ...meta }) => {
    const extra = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
    return `${ts} ${level} ${message}${extra}`;
  }),
);

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL ?? 'info',
  transports: [
    new winston.transports.Console({ format: consoleFormat }),
    new winston.transports.File({
      filename: path.join(LOG_DIR, 'framework.log'),
      format: combine(errors({ stack: true }), maskFormat(), timestamp(), json()),
      maxsize: 5 * 1024 * 1024,
      maxFiles: 3,
    }),
  ],
});

/** Scoped logger: every record carries `scope` (e.g. the class name) for easy filtering. */
export const getLogger = (scope: string): winston.Logger => logger.child({ scope });
