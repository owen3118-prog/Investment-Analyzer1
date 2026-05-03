import { Router, type IRouter } from "express";
import healthRouter from "./health";
import analyseRouter from "./analyse";
import importRouter from "./import";

const router: IRouter = Router();

router.use(healthRouter);
router.use(analyseRouter);
router.use(importRouter);

export default router;
