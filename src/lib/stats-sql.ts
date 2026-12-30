import { Prisma } from '@prisma/client';

/**
 * Prisma stores dates in UTC, in columns without a time zone. Hours and days of
 * the week shown in the statistics must be read in local time, summer time
 * included. Only for EXTRACT: keep range filters on the raw, indexed column.
 */
export const CREATED_AT_LOCAL = Prisma.sql`("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')`;

/** Same, for queries where the tickets table is aliased as `t`. */
export const T_CREATED_AT_LOCAL = Prisma.sql`(t."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')`;
