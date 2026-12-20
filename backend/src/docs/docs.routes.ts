import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { openapi } from "./openapi";

const router = Router();
router.get("/openapi.json", (_req, res) => { res.json(openapi); });
router.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: "KRYPT API • Swagger",
  swaggerOptions: { persistAuthorization: false, validatorUrl: null, displayRequestDuration: true, filter: true },
}));
export default router;
