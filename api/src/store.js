import { CosmosClient } from "@azure/cosmos";

/** One document per person, in the "plans" container partitioned by /userId. */
export function cosmosStore(connection) {
  const plans = new CosmosClient(connection).database("practice-plan").container("plans");
  return {
    async read(userId) {
      const { resource } = await plans.item("plan", userId).read();
      return resource ? { etag: resource._etag, state: resource.state } : { etag: null };
    },
    /** Returns the new etag, or null if the saved copy isn't the one the caller last saw. */
    async write(userId, state, etag) {
      const document = { id: "plan", userId, state, savedAt: new Date().toISOString() };
      try {
        const { resource } = etag === null
          ? await plans.items.create(document)
          : await plans.item("plan", userId).replace(document, { accessCondition: { type: "IfMatch", condition: etag } });
        return resource._etag;
      } catch (error) {
        if ([404, 409, 412].includes(error.code)) return null;
        throw error;
      }
    },
  };
}
