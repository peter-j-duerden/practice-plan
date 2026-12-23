import { app } from "@azure/functions";
import { handlePlan } from "./plan.js";
import { cosmosStore } from "./store.js";

let store;

app.http("plan", {
  route: "plan",
  methods: ["GET", "PUT"],
  authLevel: "anonymous", // Static Web Apps checks the sign-in; handlePlan checks who it is
  handler: async (request, context) => {
    try {
      store ??= cosmosStore(process.env.COSMOS_CONNECTION);
      const result = await handlePlan(
        { method: request.method, principal: request.headers.get("x-ms-client-principal"), text: () => request.text() },
        { store, allowedUsers: process.env.ALLOWED_USERS });
      return { ...result, headers: { "Cache-Control": "no-store" } };
    } catch (error) {
      context.error(error);
      return { status: 500 };
    }
  },
});
