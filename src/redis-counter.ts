import { connectRedis, disconnectRedis, redisClient } from "./redis.js";

const key = "rate-limiter:demo";
const windowSeconds = 60;

async function run(): Promise <void> {
    try{

        await connectRedis();

        const count = await redisClient.INCR(key);

        if(count === 1)
        {
            await redisClient.expire(key, windowSeconds);
        }

        const ttl = redisClient.TTL(key);

        console.log({count, ttl});

    }
    finally
    {
        await disconnectRedis();
    }
}


run().catch((error: unknown) => {
    console.error("Refis counter failed:", error);
    process.exitCode = 1;
})