import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";
import { logError, logInfo } from "../utils/logger.js";

const adapter = new PrismaPg({ connectionString: env.databaseUrl });
export const prisma = new PrismaClient({ adapter });

export async function connectPostgres() {
  try {
    await prisma.$connect();
    logInfo("PostgreSQL connected.");
  } catch (error) {
    logError("PostgreSQL connection error.", error);
    throw error;
  }
}

export async function closePostgresConnection() {
  await prisma.$disconnect();
}
