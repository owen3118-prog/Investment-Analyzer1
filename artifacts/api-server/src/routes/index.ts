import { Router, type IRouter } from "express";
import healthRouter from "./health";
import analyseRouter from "./analyse";
import scrapeRouter from "./scrape";
import intelRouter from "./intel";
import refurbRouter from "./refurb";
import comparablesRouter from "./comparables";
import findPropertiesRouter from "./find-properties";

const router: IRouter = Router();

router.use(healthRouter);
router.use(analyseRouter);
router.use(scrapeRouter);
router.use(intelRouter);
router.use(refurbRouter);
router.use(comparablesRouter);
router.use(findPropertiesRouter);

export default router;
