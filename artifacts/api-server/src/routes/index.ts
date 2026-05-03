import { Router, type IRouter } from "express";
import healthRouter from "./health";
import analyseRouter from "./analyse";
import scrapeRouter from "./scrape";
import intelRouter from "./intel";

const router: IRouter = Router();

router.use(healthRouter);
router.use(analyseRouter);
router.use(scrapeRouter);
router.use(intelRouter);

export default router;
