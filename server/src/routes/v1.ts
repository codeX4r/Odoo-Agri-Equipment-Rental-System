import { Router } from "express";
import { authRouter } from "./auth.js";
import { bighaSizesRouter } from "./bigha-sizes.js";
import { districtsRouter } from "./districts.js";
import { farmersRouter } from "./farmers.js";
import { mechanicRouter } from "./mechanic.js";
import { myFarmerRouter } from "./my-farmer.js";
import { usersRouter } from "./users.js";

/** Everything under /api/v1. Add new routes here. A change that breaks existing clients belongs in a v2 router. */
export const v1 = Router();
v1.use("/auth", authRouter);
v1.use("/users", usersRouter);
v1.use("/bigha-sizes", bighaSizesRouter);
v1.use("/districts", districtsRouter);
v1.use("/farmers", farmersRouter);
v1.use("/me/farmer", myFarmerRouter);
v1.use("/mechanic", mechanicRouter);
